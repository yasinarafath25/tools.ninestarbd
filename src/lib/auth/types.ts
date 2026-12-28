export interface SessionUser { id: string; email: string }
export interface Session { access: string; refresh?: string }
export interface Resolved { user: SessionUser; rotated?: Session }
export interface AuthProvider {
  /** `session` is null when the address must be confirmed by email first. */
  signUp(email: string, password: string): Promise<{ session: Session | null }>;
  signIn(email: string, password: string): Promise<Session | null>;
  signOut(session: Session): Promise<void>;
  resolve(session: Session): Promise<Resolved | null>;
  deleteUser(user: SessionUser, password: string): Promise<boolean>;
}
export class EmailTaken extends Error {}
