'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createUserSchema, ROLES, ROLE_LABELS, type Role, type User } from '@physio/shared';
import { KeyRound, MoreHorizontal, Pencil, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/form';
import {
  Avatar,
  Badge,
  Card,
  Dialog,
  DialogContent,
  FilterBar,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  PageHeader,
  Pagination,
  Segmented,
  Table,
  Td,
  Th,
} from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useResetPassword, useSaveUser, useUsers } from '@/lib/queries';
import { fromNow } from '@/lib/utils';

const ROLE_OPTIONS = [{ value: '' as const, label: 'All roles' }, ...ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))] satisfies {
  value: Role | '';
  label: string;
}[];

const COLORS = ['#0d9488', '#2563eb', '#c026d3', '#ea580c', '#16a34a', '#7c3aed', '#db2777', '#475569'];

export default function StaffPage() {
  const { isAdmin } = useSession();
  if (!isAdmin) return <NoAccess />;
  return <Staff />;
}

function Staff() {
  const { user: me } = useSession();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState<Role | ''>('');
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const { data, isPending, isError, error, refetch } = useUsers({
    page,
    pageSize: 20,
    role: role || undefined,
  });

  return (
    <>
      <PageHeader
        title="Staff"
        description="Manage accounts, roles and access."
        actions={
          <Button onClick={() => setEditing('new')}>
            <UserPlus /> Add staff member
          </Button>
        }
      />
      <Card>
        <FilterBar>
          <Segmented
            value={role}
            onChange={(v) => {
              setRole(v);
              setPage(1);
            }}
            options={ROLE_OPTIONS}
            label="Role"
          />
        </FilterBar>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : isPending ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Role</Th>
                  <Th className="hidden md:table-cell">Last sign-in</Th>
                  <Th>Status</Th>
                  <Th className="w-0">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <StaffRow key={u.id} user={u} isMe={u.id === me.id} onEdit={() => setEditing(u)} onReset={() => setResetting(u)} />
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="staff" />
          </>
        )}
      </Card>
      <UserDialog
        user={editing === 'new' ? undefined : (editing ?? undefined)}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      <ResetDialog key={resetting?.id ?? 'closed'} user={resetting} onClose={() => setResetting(null)} />
    </>
  );
}

function StaffRow({ user: u, isMe, onEdit, onReset }: { user: User; isMe: boolean; onEdit: () => void; onReset: () => void }) {
  const save = useSaveUser(u.id);
  return (
    <tr className={u.active ? '' : 'opacity-60'}>
      <Td>
        <div className="flex items-center gap-3">
          <Avatar name={u.name} color={u.color} />
          <div>
            <p className="font-medium">
              {u.name} {isMe && <span className="text-xs font-normal text-muted">(you)</span>}
            </p>
            <p className="text-xs text-muted">{u.email}</p>
          </div>
        </div>
      </Td>
      <Td>
        {ROLE_LABELS[u.role]}
        {u.specialty && <p className="text-xs text-muted">{u.specialty}</p>}
      </Td>
      <Td className="hidden text-fg-2 md:table-cell">
        {u.lastLoginAt ? fromNow(u.lastLoginAt) : <span className="text-muted">Never</span>}
      </Td>
      <Td>{u.active ? <Badge tone="success">Active</Badge> : <Badge tone="muted">Deactivated</Badge>}</Td>
      <Td>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.name}`}>
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={onEdit}>
              <Pencil /> Edit details
            </MenuItem>
            <MenuItem onSelect={onReset}>
              <KeyRound /> Reset password
            </MenuItem>
            {!isMe &&
              (u.active ? (
                <MenuItem
                  destructive
                  onSelect={() =>
                    save.mutate(
                      { active: false },
                      {
                        onSuccess: () => toast.success(`${u.name} deactivated and signed out`),
                      },
                    )
                  }
                >
                  <UserX /> Deactivate
                </MenuItem>
              ) : (
                <MenuItem
                  onSelect={() =>
                    save.mutate(
                      { active: true },
                      {
                        onSuccess: () => toast.success(`${u.name} reactivated`),
                      },
                    )
                  }
                >
                  <UserCheck /> Reactivate
                </MenuItem>
              ))}
          </MenuContent>
        </Menu>
      </Td>
    </tr>
  );
}

type FormIn = z.input<typeof createUserSchema>;
type FormOut = z.output<typeof createUserSchema>;
const editSchema = createUserSchema.omit({ password: true });

function UserDialog({ user, open, onOpenChange }: { user?: User; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSaveUser(user?.id);
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver((user ? editSchema : createUserSchema) as typeof createUserSchema),
  });
  const color = useWatch({ control, name: 'color' });

  useEffect(() => {
    if (!open) return;
    reset({
      name: user?.name ?? '',
      email: user?.email ?? '',
      password: '',
      role: user?.role ?? 'THERAPIST',
      phone: user?.phone ?? '',
      specialty: user?.specialty ?? '',
      color: user?.color ?? COLORS[0],
    });
  }, [open, user, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const { password, ...rest } = values;
    await save.mutateAsync(user ? rest : { ...rest, password });
    toast.success(user ? 'Staff member updated' : `Account created for ${values.name}`);
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={user ? 'Edit staff member' : 'Add staff member'}
        description={
          user
            ? 'Changing the role signs them out of all devices.'
            : 'Share the temporary password securely; they can change it after signing in.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" loading={save.isPending}>
              {user ? 'Save' : 'Create account'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Full name" required error={errors.name?.message} className="sm:col-span-2">
            <Input {...register('name')} />
          </Field>
          <Field label="Email" required error={errors.email?.message} className="sm:col-span-2">
            <Input type="email" autoComplete="off" {...register('email')} />
          </Field>
          {!user && (
            <Field
              label="Temporary password"
              required
              error={errors.password?.message}
              hint="At least 10 characters with a letter and a number."
              className="sm:col-span-2"
            >
              <Input type="text" autoComplete="new-password" {...register('password')} />
            </Field>
          )}
          <Field label="Role" required>
            <Select {...register('role')}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Phone">
            <Input type="tel" {...register('phone')} />
          </Field>
          <Field label="Specialty" hint="Shown when booking." className="sm:col-span-2">
            <Input {...register('specialty')} />
          </Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-[0.8125rem] font-medium text-fg-2">Calendar colour</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  onClick={() => setValue('color', c, { shouldDirty: true })}
                  className="size-7 rounded-full ring-offset-2 ring-offset-surface transition-shadow aria-checked:ring-2 aria-checked:ring-fg"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Keyed by user id in the parent, so the password field starts empty each time it opens.
function ResetDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const reset = useResetPassword();
  const [password, setPassword] = useState('');
  const valid = password.length >= 10 && /[A-Za-z]/.test(password) && /\d/.test(password);
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="sm"
        title={`Reset password for ${user?.name ?? ''}`}
        description="They'll be signed out of every device."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!valid}
              loading={reset.isPending}
              onClick={() =>
                user &&
                reset.mutate(
                  { id: user.id, password },
                  {
                    onSuccess: () => {
                      toast.success('Password reset');
                      onClose();
                    },
                  },
                )
              }
            >
              Reset password
            </Button>
          </>
        }
      >
        <Field label="New temporary password" hint="At least 10 characters with a letter and a number.">
          <Input type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}
