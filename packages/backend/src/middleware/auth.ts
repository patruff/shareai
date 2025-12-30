import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AppError } from './errorHandler';

const prisma = new PrismaClient();

export interface AuthRequest extends Request {
  userId?: string;
  user?: any;
}

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('No token provided', 401);
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        familyManager: true,
        familyMember: true,
      },
    });

    if (!user) {
      throw new AppError('User not found', 401);
    }

    req.userId = user.id;
    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError('Invalid token', 401));
    } else {
      next(error);
    }
  }
};

export const requireFamilyManager = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user?.familyManager) {
    throw new AppError('Family manager access required', 403);
  }
  next();
};

export const requireFamilyMember = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user?.familyMember) {
    throw new AppError('Family member access required', 403);
  }
  next();
};
