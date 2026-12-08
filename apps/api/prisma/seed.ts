/**
 * Demo data for local development. WIPES the database first.
 *   npm run db:seed        (from the repo root)
 * Runs with Node's built-in TypeScript type stripping, so keep this file free of
 * enums, namespaces and parameter properties.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed a production database.');
  process.exit(1);
}

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'Physio2026!';

// Deterministic PRNG so every seed produces the same clinic.
let state = 20261207;
const rand = () => {
  state |= 0;
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;

const DAY = 86_400_000;
const today = new Date();
today.setHours(0, 0, 0, 0);
const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date(today.getTime() + dayOffset * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const objectIdHex = () =>
  Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0') + Array.from({ length: 16 }, () => Math.floor(rand() * 16).toString(16)).join('');

async function wipe() {
  await prisma.auditLog.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.exerciseProgram.deleteMany();
  await prisma.clinicalNote.deleteMany();
  await prisma.treatmentPlan.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.exercise.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  await prisma.counter.deleteMany();
  await prisma.clinicSettings.deleteMany();
}

/** Collections this app owns (the @@map names in schema.prisma). */
const OWN_COLLECTIONS = new Set([
  'users',
  'sessions',
  'patients',
  'appointments',
  'treatment_plans',
  'clinical_notes',
  'exercises',
  'exercise_programs',
  'invoices',
  'counters',
  'audit_logs',
  'clinic_settings',
]);

/** Refuse to wipe a database that also holds another application's data. */
async function assertOwnDatabase() {
  const res = (await prisma.$runCommandRaw({
    listCollections: 1,
    nameOnly: true,
  })) as {
    cursor: { firstBatch: { name: string }[] };
  };
  const foreign = res.cursor.firstBatch.map((c) => c.name).filter((n) => !OWN_COLLECTIONS.has(n) && !n.startsWith('system.'));
  if (foreign.length) {
    console.error(
      `Refusing to seed: this database contains collections that don't belong to PhysioCare (${foreign.join(', ')}).\n` +
        'Seeding wipes the database. Point DATABASE_URL at a dedicated database instead.',
    );
    process.exit(1);
  }
}

async function main() {
  await assertOwnDatabase();
  console.log('Wiping database…');
  await wipe();

  await prisma.clinicSettings.create({
    data: {
      id: 'clinic',
      name: 'PhysioCare Clinic',
      phone: '+1 555 0100',
      email: 'hello@physiocare.dev',
      address: '120 Harbour Street, Suite 4',
      invoiceFooter: 'Thank you for choosing PhysioCare. Please quote the invoice number with your payment.',
    },
  });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  // ── Staff ────────────────────────────────────────────────────────────────
  const admin = await prisma.user.create({
    data: {
      email: 'admin@physiocare.dev',
      name: 'Leila Mansour',
      role: 'ADMIN',
      passwordHash,
      color: '#475569',
    },
  });
  const therapists = await Promise.all(
    [
      {
        email: 'amina@physiocare.dev',
        name: 'Amina Yusuf',
        specialty: 'Sports & orthopaedics',
        color: '#0d9488',
      },
      {
        email: 'daniel@physiocare.dev',
        name: 'Daniel Okafor',
        specialty: 'Spinal & musculoskeletal',
        color: '#2563eb',
      },
      {
        email: 'sara@physiocare.dev',
        name: 'Sara Haddad',
        specialty: 'Neurological rehabilitation',
        color: '#c026d3',
      },
    ].map((t) => prisma.user.create({ data: { ...t, role: 'THERAPIST', passwordHash } })),
  );
  await prisma.user.create({
    data: {
      email: 'frontdesk@physiocare.dev',
      name: 'Omar Farouk',
      role: 'RECEPTIONIST',
      passwordHash,
      color: '#ea580c',
    },
  });

  // ── Exercise library ─────────────────────────────────────────────────────
  const exerciseData = [
    [
      'Quadriceps sets',
      'KNEE',
      'STRENGTH',
      'BEGINNER',
      'Sit with leg straight. Tighten the thigh muscle, pressing the back of the knee down. Hold, then relax.',
      3,
      10,
      5,
    ],
    [
      'Straight leg raise',
      'KNEE',
      'STRENGTH',
      'BEGINNER',
      'Lie on your back, one knee bent. Tighten the straight leg and lift it to the height of the other knee. Lower slowly.',
      3,
      12,
      null,
    ],
    [
      'Mini squats',
      'KNEE',
      'FUNCTIONAL',
      'INTERMEDIATE',
      'Stand holding a stable surface. Bend knees to 45° keeping heels down and knees over toes. Return to standing.',
      3,
      10,
      null,
    ],
    [
      'Heel slides',
      'KNEE',
      'MOBILITY',
      'BEGINNER',
      'Lie on your back. Slide the heel towards the buttock to bend the knee as far as comfortable, then straighten.',
      2,
      15,
      null,
    ],
    [
      'Pendulum swings',
      'SHOULDER',
      'MOBILITY',
      'BEGINNER',
      'Lean forward supported on a table. Let the arm hang and gently swing in small circles, both directions.',
      2,
      20,
      null,
    ],
    [
      'Wall slides',
      'SHOULDER',
      'MOBILITY',
      'INTERMEDIATE',
      'Stand facing a wall, forearms on the wall. Slide arms upward as far as comfortable without shrugging.',
      3,
      10,
      null,
    ],
    [
      'Resisted external rotation',
      'SHOULDER',
      'STRENGTH',
      'INTERMEDIATE',
      'Elbow at your side bent to 90°, holding a band. Rotate the forearm outward keeping the elbow tucked in.',
      3,
      12,
      null,
    ],
    [
      'Scapular squeezes',
      'UPPER_BACK',
      'STRENGTH',
      'BEGINNER',
      'Sit tall. Squeeze shoulder blades together and down. Hold, then release.',
      3,
      10,
      5,
    ],
    [
      'Chin tucks',
      'NECK',
      'MOBILITY',
      'BEGINNER',
      'Sit tall and gently draw the chin straight back, making a double chin. Hold, then relax.',
      3,
      10,
      5,
    ],
    [
      'Upper trapezius stretch',
      'NECK',
      'STRETCHING',
      'BEGINNER',
      'Tilt ear towards shoulder, gently assisting with the hand. Feel a stretch on the opposite side.',
      2,
      3,
      30,
    ],
    [
      'Cat–camel',
      'LOWER_BACK',
      'MOBILITY',
      'BEGINNER',
      'On hands and knees, slowly arch the back up then let it sag down, moving within a comfortable range.',
      2,
      10,
      null,
    ],
    [
      'Bird dog',
      'LOWER_BACK',
      'STRENGTH',
      'INTERMEDIATE',
      'On hands and knees, extend the opposite arm and leg keeping the back level. Hold, then switch sides.',
      3,
      8,
      5,
    ],
    [
      'Glute bridge',
      'HIP',
      'STRENGTH',
      'BEGINNER',
      'Lie on your back, knees bent. Squeeze buttocks and lift hips until in line with knees and shoulders.',
      3,
      12,
      3,
    ],
    [
      'Clamshells',
      'HIP',
      'STRENGTH',
      'BEGINNER',
      'Lie on your side with knees bent. Keeping feet together, lift the top knee without rolling the pelvis back.',
      3,
      15,
      null,
    ],
    [
      'Calf raises',
      'ANKLE_FOOT',
      'STRENGTH',
      'BEGINNER',
      'Stand holding support. Rise onto your toes, then lower slowly over three seconds.',
      3,
      15,
      null,
    ],
    [
      'Single-leg balance',
      'ANKLE_FOOT',
      'BALANCE',
      'INTERMEDIATE',
      'Stand on one leg near a support. Progress by closing your eyes or standing on a cushion.',
      3,
      3,
      30,
    ],
    [
      'Wrist flexor stretch',
      'WRIST_HAND',
      'STRETCHING',
      'BEGINNER',
      'Arm straight, palm up. Use the other hand to gently pull the fingers back.',
      2,
      3,
      30,
    ],
    ['Stationary cycling', 'GENERAL', 'CARDIO', 'BEGINNER', 'Cycle at a comfortable, steady pace with low resistance.', 1, 1, 900],
  ] as const;
  const exercises = await Promise.all(
    exerciseData.map(([name, bodyRegion, category, difficulty, instructions, sets, reps, hold]) =>
      prisma.exercise.create({
        data: {
          name,
          bodyRegion,
          category,
          difficulty,
          instructions,
          defaultSets: sets,
          defaultReps: reps,
          defaultHoldSeconds: hold,
        },
      }),
    ),
  );
  const exercisesFor = (region: string) => exercises.filter((e) => e.bodyRegion === region);

  // ── Patients ─────────────────────────────────────────────────────────────
  const people = [
    ['Noor', 'Al-Sayed', 'FEMALE'],
    ['James', 'Whitfield', 'MALE'],
    ['Fatima', 'Bello', 'FEMALE'],
    ['Lucas', 'Moreau', 'MALE'],
    ['Hana', 'Kobayashi', 'FEMALE'],
    ['Ahmed', 'Rahman', 'MALE'],
    ['Grace', 'Mensah', 'FEMALE'],
    ['Mateo', 'García', 'MALE'],
    ['Zainab', 'Hussein', 'FEMALE'],
    ['Oliver', 'Bennett', 'MALE'],
    ['Priya', 'Sharma', 'FEMALE'],
    ['Yusuf', 'Demir', 'MALE'],
    ['Chloe', 'Dubois', 'FEMALE'],
    ['Kwame', 'Asante', 'MALE'],
    ['Mariam', 'Khalil', 'FEMALE'],
    ['Ethan', 'Clarke', 'MALE'],
    ['Aisha', 'Mohammed', 'FEMALE'],
    ['Samuel', 'Adeyemi', 'MALE'],
    ['Layla', 'Nasser', 'FEMALE'],
    ['Thomas', 'Novak', 'MALE'],
    ['Sofia', 'Rossi', 'FEMALE'],
    ['Ibrahim', 'Saleh', 'MALE'],
    ['Emma', 'Lindqvist', 'FEMALE'],
    ['Ravi', 'Patel', 'MALE'],
  ] as const;
  const cases = [
    {
      region: 'KNEE',
      diagnosis: 'Post-op ACL reconstruction (right)',
      icd: 'Z47.89',
    },
    {
      region: 'LOWER_BACK',
      diagnosis: 'Non-specific low back pain',
      icd: 'M54.50',
    },
    {
      region: 'SHOULDER',
      diagnosis: 'Rotator cuff tendinopathy (left)',
      icd: 'M75.12',
    },
    { region: 'NECK', diagnosis: 'Mechanical neck pain', icd: 'M54.2' },
    {
      region: 'ANKLE_FOOT',
      diagnosis: 'Lateral ankle sprain, grade II',
      icd: 'S93.401A',
    },
    {
      region: 'HIP',
      diagnosis: 'Greater trochanteric pain syndrome',
      icd: 'M70.61',
    },
    {
      region: 'KNEE',
      diagnosis: 'Patellofemoral pain syndrome',
      icd: 'M22.2X1',
    },
  ] as const;

  const patients = [];
  for (let i = 0; i < people.length; i++) {
    const [firstName, lastName, gender] = people[i];
    const therapist = therapists[i % therapists.length];
    patients.push(
      await prisma.patient.create({
        data: {
          mrn: `PT-${String(i + 1).padStart(6, '0')}`,
          firstName,
          lastName,
          gender,
          dateOfBirth: new Date(Date.UTC(between(1952, 2006), between(0, 11), between(1, 28))),
          phone: `+1 555 ${String(between(100, 999))} ${String(between(1000, 9999))}`,
          email: `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z.]/g, '') + '@example.com',
          occupation: pick(['Teacher', 'Software engineer', 'Nurse', 'Retired', 'Student', 'Electrician', 'Accountant', 'Chef']),
          address: {
            line1: `${between(1, 400)} ${pick(['Cedar', 'Maple', 'Harbour', 'Olive', 'Station'])} Road`,
            city: pick(['Springfield', 'Riverton', 'Lakeside']),
            state: null,
            postalCode: String(between(10000, 99999)),
            country: 'United States',
          },
          emergencyContact: {
            name: `${pick(['Sam', 'Alex', 'Jordan', 'Rana'])} ${lastName}`,
            relationship: pick(['Spouse', 'Parent', 'Sibling']),
            phone: `+1 555 ${between(100, 999)} ${between(1000, 9999)}`,
          },
          insurance:
            rand() > 0.3
              ? {
                  provider: pick(['BlueCross', 'Aetna', 'Cigna', 'UnitedHealthcare']),
                  policyNumber: `POL-${between(100000, 999999)}`,
                  groupNumber: null,
                  notes: null,
                }
              : null,
          referralSource: pick(['GP referral', 'Orthopaedic surgeon', 'Self-referral', 'Sports club']),
          referringPhysician: rand() > 0.4 ? `Dr. ${pick(['Chen', 'Okoye', 'Haddad', 'Fischer'])}` : null,
          primaryTherapistId: therapist.id,
          medicalHistory: pick([
            'No significant history.',
            'Type 2 diabetes, well controlled.',
            'Hypertension.',
            'Previous right knee arthroscopy (2019).',
            'Asthma.',
          ]),
          medications: pick([null, 'Metformin 500mg', 'Ibuprofen as needed', 'Lisinopril 10mg']),
          allergies: rand() > 0.75 ? [pick(['Penicillin', 'Latex', 'NSAIDs'])] : [],
          tags: rand() > 0.7 ? [pick(['Athlete', 'Post-surgical', 'Workers comp', 'Chronic pain'])] : [],
          status: i >= 21 ? (i === 23 ? 'DISCHARGED' : 'INACTIVE') : 'ACTIVE',
          createdAt: new Date(today.getTime() - between(2, 90) * DAY),
        },
      }),
    );
  }
  await prisma.counter.create({
    data: { id: 'patient_mrn', seq: patients.length },
  });
  const active = patients.filter((p) => p.status === 'ACTIVE');

  // ── Treatment plans ──────────────────────────────────────────────────────
  const plans = new Map<string, { id: string; region: string; therapistId: string }>();
  for (const [i, p] of active.slice(0, 16).entries()) {
    const c = cases[i % cases.length];
    const plan = await prisma.treatmentPlan.create({
      data: {
        patientId: p.id,
        therapistId: p.primaryTherapistId!,
        diagnosis: c.diagnosis,
        icd10Code: c.icd,
        bodyRegion: c.region,
        startDate: new Date(today.getTime() - 24 * DAY),
        endDate: new Date(today.getTime() + 40 * DAY),
        plannedSessions: 12,
        frequency: '2x / week',
        goals: [
          {
            description: 'Reduce pain to ≤ 2/10 with daily activities',
            targetDate: new Date(today.getTime() + 21 * DAY),
            status: 'IN_PROGRESS',
          },
          {
            description: 'Restore full functional range of motion',
            targetDate: new Date(today.getTime() + 35 * DAY),
            status: 'IN_PROGRESS',
          },
          {
            description: 'Return to work / sport without restriction',
            targetDate: new Date(today.getTime() + 40 * DAY),
            status: 'NOT_STARTED',
          },
        ],
        precautions: i % 4 === 0 ? 'Avoid deep flexion beyond 90° until week 6.' : null,
      },
    });
    plans.set(p.id, {
      id: plan.id,
      region: c.region,
      therapistId: p.primaryTherapistId!,
    });
  }

  // ── Appointments (3 weeks back → 2 weeks ahead, weekdays) ───────────────
  const slots = [8, 9, 10, 11, 13, 14, 15, 16];
  const appts: {
    id: string;
    patientId: string;
    therapistId: string;
    startsAt: Date;
    status: string;
  }[] = [];
  for (let d = -21; d <= 14; d++) {
    const day = at(d, 0);
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    // At most one visit per patient per day, as in a real clinic.
    const bookedToday = new Set<string>();
    for (const t of therapists) {
      const own = active.filter((p) => p.primaryTherapistId === t.id);
      for (const hour of slots) {
        if (rand() < (d < 0 ? 0.35 : d === 0 ? 0.2 : 0.5)) continue; // free slots
        const free = own.filter((p) => !bookedToday.has(p.id));
        if (!free.length) break;
        const patient = pick(free);
        bookedToday.add(patient.id);

        const startsAt = at(d, hour);
        const endsAt = new Date(startsAt.getTime() + 45 * 60_000);
        const nowH = new Date().getHours();
        let status: string;
        if (d < 0) status = rand() < 0.86 ? 'COMPLETED' : rand() < 0.5 ? 'NO_SHOW' : 'CANCELLED';
        else if (d === 0) status = hour + 1 <= nowH ? 'COMPLETED' : hour <= nowH ? 'CHECKED_IN' : rand() < 0.6 ? 'CONFIRMED' : 'SCHEDULED';
        else status = rand() < 0.4 ? 'CONFIRMED' : 'SCHEDULED';

        const appt = await prisma.appointment.create({
          data: {
            patientId: patient.id,
            therapistId: t.id,
            startsAt,
            endsAt,
            type: d < -18 ? 'INITIAL_ASSESSMENT' : rand() < 0.08 ? 'REASSESSMENT' : rand() < 0.06 ? 'TELEHEALTH' : 'FOLLOW_UP',
            status: status as never,
            room: pick(['Room 1', 'Room 2', 'Gym', 'Room 3']),
            cancellationReason: status === 'CANCELLED' ? pick(['Patient unwell', 'Work commitment', 'Transport issue']) : null,
            checkedInAt: status === 'COMPLETED' || status === 'CHECKED_IN' ? startsAt : null,
            completedAt: status === 'COMPLETED' ? endsAt : null,
            createdById: admin.id,
          },
        });
        appts.push({
          id: appt.id,
          patientId: patient.id,
          therapistId: t.id,
          startsAt,
          status,
        });
      }
    }
  }

  // ── SOAP notes for completed visits (pain trends downward) ──────────────
  const completedByPatient = new Map<string, typeof appts>();
  for (const a of appts.filter((x) => x.status === 'COMPLETED')) {
    completedByPatient.set(a.patientId, [...(completedByPatient.get(a.patientId) ?? []), a]);
  }
  let notes = 0;
  for (const [patientId, visits] of completedByPatient) {
    const plan = plans.get(patientId);
    visits.sort((a, b) => +a.startsAt - +b.startsAt);
    let pain = between(6, 8);
    for (const [i, v] of visits.entries()) {
      const isLatest = i === visits.length - 1;
      const flexion = 70 + i * 8 + between(-3, 3);
      await prisma.clinicalNote.create({
        data: {
          patientId,
          therapistId: v.therapistId,
          appointmentId: v.id,
          planId: plan?.id ?? null,
          sessionDate: v.startsAt,
          subjective: `Reports pain ${pain}/10, ${pick(['worse in the morning', 'aggravated by stairs', 'improving week on week', 'eased by home exercises'])}. Sleep ${pick(['disturbed', 'improving', 'good'])}.`,
          objective: `Active ROM improving. ${plan?.region === 'KNEE' ? `Knee flexion ${flexion}°.` : 'Mild guarding on palpation.'} Strength 4/5. Gait ${pick(['antalgic', 'near-normal', 'normal'])}.`,
          assessment: `Progressing as expected towards goals. ${pain <= 3 ? 'Ready to progress loading.' : 'Continue current phase.'}`,
          plan: 'Continue HEP. Progress resistance next session. Review in 3–4 days.',
          painLevel: pain,
          interventions: [
            pick(['Manual therapy', 'Soft tissue release']),
            'Therapeutic exercise',
            pick(['Gait training', 'Education', 'Taping']),
          ],
          measurements: plan?.region === 'KNEE' ? [{ name: 'Knee flexion', value: flexion, unit: '°' }] : [],
          // Leave the most recent note unsigned for some therapists so the "to sign" queue has data.
          signedAt: isLatest && rand() < 0.5 ? null : new Date(v.startsAt.getTime() + 60 * 60_000),
        },
      });
      notes++;
      pain = Math.max(1, pain - between(0, 1));
    }
  }

  // ── Home exercise programmes ─────────────────────────────────────────────
  for (const [patientId, plan] of [...plans].slice(0, 10)) {
    const chosen = exercisesFor(plan.region).slice(0, 3);
    if (!chosen.length) continue;
    await prisma.exerciseProgram.create({
      data: {
        patientId,
        planId: plan.id,
        title: 'Phase 1 home programme',
        instructions: 'Complete once daily. Mild discomfort (≤ 3/10) is acceptable; stop if pain increases.',
        items: chosen.map((e) => ({
          exerciseId: e.id,
          name: e.name,
          sets: e.defaultSets,
          reps: e.defaultReps,
          holdSeconds: e.defaultHoldSeconds,
          frequency: 'Daily',
          notes: null,
        })),
        createdById: plan.therapistId,
      },
    });
  }

  // ── Invoices ─────────────────────────────────────────────────────────────
  let invSeq = 0;
  const year = today.getFullYear();
  for (const [patientId, visits] of [...completedByPatient].slice(0, 14)) {
    const billable = visits.filter((v) => v.startsAt < at(-2, 0)).slice(0, 3);
    if (!billable.length) continue;
    const items = billable.map((v) => ({
      description: `Physiotherapy session — ${v.startsAt.toISOString().slice(0, 10)}`,
      quantity: 1,
      unitPrice: 85,
      amount: 85,
      appointmentId: v.id,
    }));
    const total = items.length * 85;
    const issueDate = new Date(billable[billable.length - 1].startsAt.getTime() + DAY);
    const roll = rand();
    const paid = roll < 0.45 ? total : roll < 0.7 ? 85 : 0;
    await prisma.invoice.create({
      data: {
        number: `INV-${year}-${String(++invSeq).padStart(5, '0')}`,
        patientId,
        issueDate,
        dueDate: new Date(issueDate.getTime() + 14 * DAY),
        items,
        subtotal: total,
        total,
        amountPaid: paid,
        status: paid === total ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'ISSUED',
        payments: paid
          ? [
              {
                id: objectIdHex(),
                amount: paid,
                method: pick(['CARD', 'CASH', 'INSURANCE']),
                reference: null,
                paidAt: new Date(issueDate.getTime() + between(0, 5) * DAY),
                recordedById: admin.id,
              },
            ]
          : [],
        createdById: admin.id,
      },
    });
  }
  await prisma.counter.create({ data: { id: `invoice_${year}`, seq: invSeq } });

  console.log(
    `Seeded ${therapists.length + 2} staff, ${patients.length} patients, ${appts.length} appointments, ` +
      `${plans.size} plans, ${notes} notes, ${exercises.length} exercises, ${invSeq} invoices.`,
  );
  console.log(`\nSign in with any of these (password: ${DEMO_PASSWORD})`);
  console.log('  admin@physiocare.dev      Administrator');
  console.log('  amina@physiocare.dev      Physiotherapist');
  console.log('  frontdesk@physiocare.dev  Front desk');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
