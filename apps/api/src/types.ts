import { Request } from 'express';

// A JWT-authenticated request carries the user's id (sub) and email.
export interface AuthedRequest extends Request {
  user?: { sub: string; email: string };
}

export type Role = 'OWNER' | 'MEMBER';
