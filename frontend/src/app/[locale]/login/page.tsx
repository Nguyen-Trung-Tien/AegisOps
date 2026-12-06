'use client';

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
import { AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

type LoginResponse = components['schemas']['LoginResponseDto'];

export default function LoginPage() {
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const router = useRouter();
  const { setSessionUser } = useAuth();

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
    mutationFn: async (values: LoginFormValues) => {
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
  });

  const onSubmit = (values: LoginFormValues) => {
    if (loginMutation.isPending) {
      return;
    }
    loginMutation.mutate(values);
  };

  const errorCode =
    loginMutation.error instanceof ApiClientError
      ? loginMutation.error.code
      : loginMutation.error
        ? 'INTERNAL_SERVER_ERROR'
        : null;

  const translatedError = errorCode
    ? tErrors.has(errorCode)
      ? tErrors(errorCode)
      : tErrors('INTERNAL_SERVER_ERROR')
    : null;

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-canvas px-4">
      <Card className="w-full max-w-[400px] border-border-subtle bg-surface">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-accent-primary/15 text-accent-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <CardTitle className="text-xl tracking-tight">
            {tAuth('title')}
          </CardTitle>
          <CardDescription>{tAuth('subtitle')}</CardDescription>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {translatedError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-danger/30 bg-status-danger/10 p-3 text-xs text-status-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{translatedError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">{tAuth('emailLabel')}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder={tAuth('emailPlaceholder')}
                disabled={loginMutation.isPending}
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
                placeholder={tAuth('passwordPlaceholder')}
                disabled={loginMutation.isPending}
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
              <Lock className="h-4 w-4" />
              {loginMutation.isPending ? tAuth('submitting') : tAuth('submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
