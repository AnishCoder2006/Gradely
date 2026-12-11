// Creates an admin account, or promotes an existing account to admin.
//
// Admins cannot sign up through the API, so this is how an operator makes one.
// Credentials come from environment variables, not arguments, so the password
// never lands in shell history or the process list:
//
//   ADMIN_NAME="Priya Raman" ADMIN_EMAIL=admin@college.edu ADMIN_PASSWORD=... npm run create-admin
//
// MONGO_URI is read from the environment or student-record-backend/.env.
import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const MIN_PASSWORD_LENGTH = 12;

export interface AdminInput {
  name?: string;
  email?: string;
  password?: string;
}

export type AdminResult = { action: 'created' | 'promoted' | 'unchanged'; email: string };

export function validateAdminInput({ name, email, password }: AdminInput): string | null {
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return 'ADMIN_EMAIL must be a valid email address';
  if (!password) return 'ADMIN_PASSWORD is required';
  if (password.length < MIN_PASSWORD_LENGTH) return `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (name !== undefined && name.trim().length < 2) return 'ADMIN_NAME must be at least 2 characters';
  return null;
}

// An existing account keeps its password and is only promoted, so this command
// cannot be used to take over someone else's account by resetting it.
export async function createOrPromoteAdmin(input: AdminInput): Promise<AdminResult> {
  const error = validateAdminInput(input);
  if (error) throw new Error(error);

  const email = input.email!.toLowerCase().trim();
  const existing = await User.findOne({ email });

  if (existing) {
    if (existing.role === 'admin' && existing.isActive) return { action: 'unchanged', email };
    existing.role = 'admin';
    existing.isActive = true;
    await existing.save();
    return { action: 'promoted', email };
  }

  await User.create({
    name: input.name?.trim() || 'Administrator',
    email,
    password: input.password,
    role: 'admin',
    isActive: true,
  });
  return { action: 'created', email };
}

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is not set');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    const result = await createOrPromoteAdmin({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });
    const messages = {
      created: `Created admin account ${result.email}`,
      promoted: `Promoted ${result.email} to admin (password unchanged)`,
      unchanged: `${result.email} is already an admin`,
    };
    console.log(messages[result.action]);
  } catch (err) {
    console.error((err as Error).message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  void main();
}
