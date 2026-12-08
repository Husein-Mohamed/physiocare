import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { agent, cookies, createApp, login, me, PASSWORD, USERS, type Agent } from './helpers.js';

let app: INestApplication;
let admin: Agent;

beforeAll(async () => {
  app = await createApp();
  admin = await login(app, USERS.admin);
});
afterAll(() => app?.close());

/** A fresh staff account, so password and deactivation tests never touch the demo users. */
async function newStaff(role = 'RECEPTIONIST', password = 'Start-pass-2026') {
  const email = `staff.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@clinic.test`;
  const res = await admin.post('/api/users').send({ name: 'Temp Staff', email, password, role }).expect(201);
  return { id: res.body.id as string, email, password };
}

describe('sign in', () => {
  it('sets httpOnly session cookies and never returns the password hash', async () => {
    const res = await agent(app).post('/api/auth/login').send({ email: USERS.admin, password: PASSWORD }).expect(200);
    const c = cookies(res);
    expect(c.pc_access).toMatch(/HttpOnly/i);
    expect(c.pc_access).toMatch(/SameSite=Lax/i);
    expect(c.pc_refresh).toMatch(/HttpOnly/i);
    expect(c.pc_refresh).toMatch(/Path=\/api\/auth/i);
    expect(c.pc_session).toBeDefined();
    expect(res.body.user).toMatchObject({ email: USERS.admin, role: 'ADMIN' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('accepts the email in any case and with spaces', async () => {
    await agent(app).post('/api/auth/login').send({ email: `  ${USERS.admin.toUpperCase()} `, password: PASSWORD }).expect(200);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await agent(app).post('/api/auth/login').send({ email: USERS.admin, password: 'wrong-password-1' }).expect(401);
    const unknown = await agent(app).post('/api/auth/login').send({ email: 'nobody@clinic.test', password: 'wrong-password-1' }).expect(401);
    expect(wrong.body.message).toBe('Incorrect email or password');
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('rejects malformed input', async () => {
    await agent(app).post('/api/auth/login').send({ email: 'not-an-email', password: 'x' }).expect(400);
    await agent(app).post('/api/auth/login').send({}).expect(400);
  });

  it('refuses deactivated accounts', async () => {
    const s = await newStaff();
    await admin.patch(`/api/users/${s.id}`).send({ active: false }).expect(200);
    const res = await agent(app).post('/api/auth/login').send({ email: s.email, password: s.password }).expect(401);
    expect(res.body.message).toMatch(/deactivated/);
  });

  it('rate-limits repeated attempts from one address', async () => {
    const a = agent(app, '10.99.0.1');
    for (let i = 0; i < 10; i++) await a.post('/api/auth/login').send({ email: USERS.admin, password: 'wrong-password-1' }).expect(401);
    await a.post('/api/auth/login').send({ email: USERS.admin, password: PASSWORD }).expect(429);
    // Other people behind the same address (a shared proxy or office network) can still sign in.
    await a.post('/api/auth/login').send({ email: USERS.frontdesk, password: PASSWORD }).expect(200);
    // Another address is unaffected.
    await agent(app).post('/api/auth/login').send({ email: USERS.admin, password: PASSWORD }).expect(200);
  });
});

describe('session', () => {
  it('requires sign-in for every non-public route', async () => {
    const server = request(app.getHttpServer());
    await server.get('/api/auth/me').expect(401);
    await server.get('/api/patients').expect(401);
    await server.get('/api/patients').set('Cookie', 'pc_access=not-a-jwt').expect(401);
    await server.get('/api/patients').set('Authorization', 'Bearer not-a-jwt').expect(401);
  });

  it('rejects a token signed with another key or algorithm', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ sub: 'x', sid: 'y', role: 'ADMIN' })).toString('base64url');
    await request(app.getHttpServer()).get('/api/patients').set('Authorization', `Bearer ${header}.${body}.`).expect(401);
  });

  it('returns the signed-in user', async () => {
    const user = await me(admin);
    expect(user).toMatchObject({ email: USERS.admin, role: 'ADMIN' });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('rotates the refresh token, and a replayed old token ends the session (theft detection)', async () => {
    const a = agent(app);
    const first = await a.post('/api/auth/login').send({ email: USERS.frontdesk, password: PASSWORD }).expect(200);
    const oldRefresh = cookies(first).pc_refresh.split(';')[0];

    const rotated = await a.post('/api/auth/refresh').expect(200);
    const newRefresh = cookies(rotated).pc_refresh.split(';')[0];
    expect(newRefresh).not.toBe(oldRefresh);
    await a.get('/api/auth/me').expect(200);

    // An attacker replays the stolen, already-used token: refused, and the whole session is revoked.
    await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', oldRefresh).expect(401);
    await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', newRefresh).expect(401);
    await a.get('/api/auth/me').expect(401);
  });

  it('refuses refresh without a valid token', async () => {
    const server = request(app.getHttpServer());
    await server.post('/api/auth/refresh').expect(401);
    await server.post('/api/auth/refresh').set('Cookie', 'pc_refresh=garbage').expect(401);
    await server.post('/api/auth/refresh').set('Cookie', 'pc_refresh=0123456789abcdef01234567.wrong').expect(401);
  });

  it('logout clears cookies and kills the access token immediately', async () => {
    const a = agent(app);
    const res = await a.post('/api/auth/login').send({ email: USERS.frontdesk, password: PASSWORD }).expect(200);
    const access = cookies(res).pc_access.split(';')[0];
    const out = await a.post('/api/auth/logout').expect(204);
    expect(cookies(out).pc_access).toMatch(/pc_access=;/);
    // Even a copy of the old access token (still within its 15 minutes) no longer works.
    await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', access).expect(401);
    await a.post('/api/auth/refresh').expect(401);
  });

  it('deactivating an account signs it out everywhere at once', async () => {
    const s = await newStaff();
    const a = await login(app, s.email, s.password);
    await a.get('/api/patients').expect(200);
    await admin.patch(`/api/users/${s.id}`).send({ active: false }).expect(200);
    await a.get('/api/patients').expect(401);
  });

  it('a role change applies on the next request', async () => {
    const s = await newStaff('ADMIN');
    const a = await login(app, s.email, s.password);
    await a.get('/api/audit-logs').expect(200);
    await admin.patch(`/api/users/${s.id}`).send({ role: 'RECEPTIONIST' }).expect(200);
    // The role change revokes sessions; after signing in again the new role applies.
    await a.get('/api/audit-logs').expect(401);
    const again = await login(app, s.email, s.password);
    await again.get('/api/audit-logs').expect(403);
  });
});

describe('change password', () => {
  it('checks the current password and the strength rules', async () => {
    const s = await newStaff();
    const a = await login(app, s.email, s.password);
    await a.post('/api/auth/change-password').send({ currentPassword: 'nope', newPassword: 'Another-pass-1' }).expect(400);
    await a.post('/api/auth/change-password').send({ currentPassword: s.password, newPassword: 'short1' }).expect(400);
    await a.post('/api/auth/change-password').send({ currentPassword: s.password, newPassword: 'no-digits-here' }).expect(400);
    await a.post('/api/auth/change-password').send({ currentPassword: s.password, newPassword: s.password }).expect(400);
  });

  it('keeps this device signed in, signs out the others, and swaps the password', async () => {
    const s = await newStaff();
    const here = await login(app, s.email, s.password);
    const other = await login(app, s.email, s.password);
    await here.post('/api/auth/change-password').send({ currentPassword: s.password, newPassword: 'Brand-new-pass-7' }).expect(204);

    await here.get('/api/auth/me').expect(200);
    await other.get('/api/auth/me').expect(401);
    await agent(app).post('/api/auth/login').send({ email: s.email, password: s.password }).expect(401);
    await login(app, s.email, 'Brand-new-pass-7');
  });

  it('an admin reset signs the user out and sets the new password', async () => {
    const s = await newStaff();
    const a = await login(app, s.email, s.password);
    await admin.post(`/api/users/${s.id}/reset-password`).send({ password: 'Reset-by-admin-9' }).expect(204);
    await a.get('/api/auth/me').expect(401);
    await login(app, s.email, 'Reset-by-admin-9');
  });
});
