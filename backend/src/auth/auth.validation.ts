import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export async function validateRegisterInput(
  email: string,
  password: string,
  displayName?: string,
): Promise<ValidationResult> {
  const dto = plainToInstance(RegisterDto, { email, password, displayName });
  const errors = await validate(dto);

  return {
    isValid: errors.length === 0,
    errors: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
}

export async function validateLoginInput(
  email: string,
  password: string,
): Promise<ValidationResult> {
  const dto = plainToInstance(LoginDto, { email, password });
  const errors = await validate(dto);

  return {
    isValid: errors.length === 0,
    errors: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
}

/**
 * Checks if a string is a valid email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Checks if a password meets minimum requirements (>= 8 chars)
 */
export function isValidPassword(password: string): boolean {
  return typeof password === 'string' && password.length >= 8;
}
