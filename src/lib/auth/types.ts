export interface SessionUser { id: string; email: string }
export interface Session { access: string; refresh?: string }
export interface Resolved { user: SessionUser; rotated?: Session }
/** People never sign up. A guest is a user made for one browser, with an address that cannot receive mail and a password nobody knows. */
export interface AuthProvider {
  createGuest(): Promise<Session>;
  resolve(session: Session): Promise<Resolved | null>;
  deleteUser(user: SessionUser): Promise<boolean>;
}
