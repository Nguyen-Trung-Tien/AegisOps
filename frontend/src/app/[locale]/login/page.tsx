'use client';

import { PageTransition } from '@/components/shared/motion';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from '@/i18n/routing';
import {
  ApiClientError,
  type ApiEnvelope,
  apiClient,
  extractApiError,
} from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { useAuth } from '@/lib/auth/auth-context';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

type LoginResponse = components['schemas']['LoginResponseDto'];

export default function LoginPage() {
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const router = useRouter();
  const { setSessionUser } = useAuth();
  const shouldReduceMotion = useReducedMotion();
  const [step, setStep] = useState<'credentials' | 'totp'>('credentials');
  const [totpCode, setTotpCode] = useState('');
  const [pendingCreds, setPendingCreds] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const loginSchema = z.object({
    email: z.string().email(tAuth('validation.emailInvalid')),
    password: z.string().min(8, tAuth('validation.passwordMin')),
  });

  type LoginFormValues = z.infer<typeof loginSchema>;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (values: {
      email: string;
      password: string;
      totpCode?: string;
    }) => {
      const { data, error, response } = await apiClient.POST(
        '/api/v1/auth/login',
        {
          body: values,
        },
      );
      if (error || !data) {
        throw extractApiError(error, response.status);
      }
      const envelope = data as unknown as ApiEnvelope<LoginResponse>;
      return envelope.data;
    },
    onSuccess: (payload) => {
      setSessionUser(payload.accessToken, payload.user);
      router.replace('/');
    },
    onError: (err, variables) => {
      if (err instanceof ApiClientError && err.code === 'AUTH_2FA_REQUIRED') {
        setPendingCreds({
          email: variables.email,
          password: variables.password,
        });
        setStep('totp');
      }
    },
  });

  const onSubmitCredentials = (values: LoginFormValues) => {
    if (loginMutation.isPending) return;
    loginMutation.mutate(values);
  };

  const onSubmitTotp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCreds || loginMutation.isPending) return;
    if (!/^\d{6}$/.test(totpCode)) return;
    loginMutation.mutate({
      ...pendingCreds,
      totpCode,
    });
  };

  const errorCode =
    loginMutation.error instanceof ApiClientError
      ? loginMutation.error.code === 'AUTH_2FA_REQUIRED'
        ? null
        : loginMutation.error.code
      : loginMutation.error
        ? 'INTERNAL_SERVER_ERROR'
        : null;

  const translatedError = errorCode
    ? tErrors.has(errorCode)
      ? tErrors(errorCode)
      : tErrors('INTERNAL_SERVER_ERROR')
    : null;

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center bg-canvas px-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] opacity-40"
      />
      <PageTransition className="relative z-10 w-full max-w-[400px]">
        <Card className="w-full border border-border-subtle bg-surface">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-accent-primary/15 text-accent-primary">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <CardTitle className="text-xl">{tAuth('title')}</CardTitle>
            <CardDescription>
              {step === 'totp' ? tAuth('totpSubtitle') : tAuth('subtitle')}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {translatedError ? (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                />
                <span>{translatedError}</span>
              </div>
            ) : null}

            <AnimatePresence mode="wait" initial={false}>
              {step === 'credentials' ? (
                <motion.form
                  key="credentials"
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, x: 12 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  onSubmit={handleSubmit(onSubmitCredentials)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="email">{tAuth('emailLabel')}</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="techlead@aegisops.local"
                      {...register('email')}
                    />
                    {errors.email ? (
                      <p className="text-xs text-status-danger">
                        {errors.email.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">{tAuth('passwordLabel')}</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••••••"
                      {...register('password')}
                    />
                    {errors.password ? (
                      <p className="text-xs text-status-danger">
                        {errors.password.message}
                      </p>
                    ) : null}
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={loginMutation.isPending}
                  >
                    {loginMutation.isPending ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Lock className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    <span>
                      {loginMutation.isPending
                        ? tAuth('signingIn')
                        : tAuth('signIn')}
                    </span>
                  </Button>
                </motion.form>
              ) : (
                <motion.form
                  key="totp"
                  initial={shouldReduceMotion ? false : { opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, x: -12 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  onSubmit={onSubmitTotp}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="totp-code">{tAuth('totpLabel')}</Label>
                    <Input
                      id="totp-code"
                      inputMode="numeric"
                      maxLength={6}
                      autoFocus
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                      placeholder="000000"
                      className="text-center font-mono text-lg tracking-[0.4em] tabular-nums"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setStep('credentials');
                        setTotpCode('');
                        loginMutation.reset();
                      }}
                      disabled={loginMutation.isPending}
                    >
                      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                    </Button>
                    <Button
                      type="submit"
                      className="flex-1"
                      disabled={
                        loginMutation.isPending || totpCode.length !== 6
                      }
                    >
                      {loginMutation.isPending ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                      )}
                      <span>{tAuth('verifyTotp')}</span>
                    </Button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
      </PageTransition>
    </div>
  );
}
