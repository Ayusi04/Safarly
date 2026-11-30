export interface AuthenticatedUser {
  uid: string;
  email: string;
  name?: string;
  picture?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
