import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  render,
  Section,
  Text,
} from '@react-email/components';
import { createElement } from 'react';

export interface BreakGlassAlertEmailProps {
  readonly actorName: string;
  readonly actorEmail: string;
  readonly assetCode: string;
  readonly assetName: string;
  readonly reason: string;
  readonly expiresAtIso: string;
  readonly reviewDueAtIso: string;
  readonly grantId: string;
}

export function BreakGlassAlertEmail(props: BreakGlassAlertEmailProps) {
  return createElement(
    Html,
    null,
    createElement(Head, null),
    createElement(
      Preview,
      null,
      `[AEGISOPS ALERT] Break-Glass ADMIN Access Activated on ${props.assetCode}`,
    ),
    createElement(
      Body,
      {
        style: {
          backgroundColor: '#09090b',
          color: '#fafafa',
          fontFamily: 'Inter, Arial, sans-serif',
          padding: '24px',
        },
      },
      createElement(
        Container,
        {
          style: {
            backgroundColor: '#111114',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '8px',
            padding: '24px',
            maxWidth: '560px',
          },
        },
        createElement(
          Heading,
          {
            style: {
              color: '#ef4444',
              fontSize: '18px',
              margin: '0 0 12px 0',
            },
          },
          'EMERGENCY BREAK-GLASS ACCESS ACTIVATED',
        ),
        createElement(
          Text,
          { style: { color: '#a1a1aa', fontSize: '14px', lineHeight: '20px' } },
          'An emergency 60-minute ADMIN grant has been activated via TOTP 2FA. Post-hoc review is required within 24 hours.',
        ),
        createElement(
          Section,
          {
            style: {
              backgroundColor: '#18181b',
              borderRadius: '6px',
              padding: '16px',
              margin: '16px 0',
            },
          },
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px' } },
            `User: ${props.actorName} (${props.actorEmail})`,
          ),
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px' } },
            `Asset: ${props.assetCode} — ${props.assetName}`,
          ),
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px' } },
            `Grant ID: ${props.grantId}`,
          ),
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px' } },
            `Expires At (UTC): ${props.expiresAtIso}`,
          ),
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px' } },
            `Review Due At (UTC): ${props.reviewDueAtIso}`,
          ),
          createElement(Hr, {
            style: { borderColor: 'rgba(255,255,255,0.08)', margin: '12px 0' },
          }),
          createElement(
            Text,
            { style: { margin: '4px 0', fontSize: '13px', color: '#fafafa' } },
            `Reason: ${props.reason}`,
          ),
        ),
      ),
    ),
  );
}

export async function renderBreakGlassAlertEmail(
  props: BreakGlassAlertEmailProps,
): Promise<{ html: string; text: string }> {
  const element = createElement(BreakGlassAlertEmail, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { html, text };
}
