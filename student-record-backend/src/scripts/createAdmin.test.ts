import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../models/User';
import { createOrPromoteAdmin, validateAdminInput } from './createAdmin';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../test/mongo';

describe('create-admin command', () => {
    beforeAll(async () => {
        await connectTestDatabase();
        await User.init();
    });
    beforeEach(clearTestDatabase);
    afterAll(disconnectTestDatabase);

    it('creates a new active admin', async () => {
        const result = await createOrPromoteAdmin({ name: 'Ops Admin', email: 'Ops@Example.com', password: 'a-long-password-123' });

        const user = await User.findOne({ email: 'ops@example.com' }).select('+password');
        expect(result.action).toBe('created');
        expect(user?.role).toBe('admin');
        expect(user?.isActive).toBe(true);
        expect(user?.password).not.toBe('a-long-password-123');
    });

    it('promotes an existing account without changing its password', async () => {
        await User.create({ name: 'Teacher', email: 'teacher@example.com', password: 'original-password', role: 'teacher' });
        const before = (await User.findOne({ email: 'teacher@example.com' }).select('+password'))!.password;

        const result = await createOrPromoteAdmin({ email: 'teacher@example.com', password: 'a-different-password' });

        const after = await User.findOne({ email: 'teacher@example.com' }).select('+password');
        expect(result.action).toBe('promoted');
        expect(after?.role).toBe('admin');
        expect(after?.password).toBe(before);
    });

    it('rejects a short password', () => {
        expect(validateAdminInput({ email: 'a@b.co', password: 'short' })).toMatch(/at least 12/);
    });
});
