import { z } from "zod";

/**
 * Shared validation schemas used by React Hook Form on the client and again
 * inside Server Actions. Field messages are static so they are safe to render.
 */
export const emailFieldSchema = z
  .string()
  .min(1, "Email is required.")
  .max(320, "Email must be 320 characters or fewer.")
  .pipe(z.email("Enter a valid email address."));

export const loginSchema = z.object({
  email: emailFieldSchema,
  password: z
    .string()
    .min(1, "Password is required.")
    .max(200, "Password must be 200 characters or fewer."),
});

export const forgotPasswordSchema = z.object({
  email: emailFieldSchema,
});

export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function getFirstValidationMessage(
  error: z.ZodError,
  fallback: string = "Please check the highlighted fields and try again.",
): string {
  return error.issues[0]?.message ?? fallback;
}
