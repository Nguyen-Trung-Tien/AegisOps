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

export interface DigestBatchEmailItem {
  readonly id: string;
  readonly senderName: string;
  readonly priority: string;
  readonly title: string;
  readonly contextUrl: string | null;
  readonly createdAtIso: string;
}

export interface DigestBatchEmailProps {
  readonly recipientName: string;
  readonly endedAtIso: string;
  readonly items: ReadonlyArray<DigestBatchEmailItem>;
}

export function DigestBatchEmail(props: DigestBatchEmailProps) {
  return createElement(
    Html,
    null,
    createElement(Head, null),
    createElement(
      Preview,
      null,
      `[AegisOps Digest] ${props.items.length} interrupt(s) held during your Deep Work session`,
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
            border: '1px solid rgba(99, 102, 241, 0.35)',
            borderRadius: '8px',
            padding: '24px',
            maxWidth: '560px',
          },
        },
        createElement(
          Heading,
          {
            style: {
              color: '#818cf8',
              fontSize: '18px',
              margin: '0 0 12px 0',
            },
          },
          'DEEP WORK DIGEST BATCH',
        ),
        createElement(
          Text,
          { style: { color: '#a1a1aa', fontSize: '14px', lineHeight: '20px' } },
          `Hi ${props.recipientName}, your Deep Work session ended at ${props.endedAtIso}. Here are the ${props.items.length} request(s) held in your Digest Queue:`,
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
          ...props.items.map((item) =>
            createElement(
              Text,
              {
                key: item.id,
                style: { margin: '6px 0', fontSize: '13px', color: '#e4e4e7' },
              },
              `[${item.priority}] ${item.title} — from ${item.senderName}${item.contextUrl ? ` (${item.contextUrl})` : ''}`,
            ),
          ),
        ),
        createElement(Hr, {
          style: { borderColor: '#27272a', margin: '16px 0' },
        }),
        createElement(
          Text,
          { style: { color: '#71717a', fontSize: '12px' } },
          'AegisOps Deep Work Firewall — Protecting uninterrupted engineering flow.',
        ),
      ),
    ),
  );
}

export async function renderDigestBatchEmail(
  props: DigestBatchEmailProps,
): Promise<{ html: string; text: string }> {
  const element = createElement(DigestBatchEmail, props);
  const html = await render(element);
  const text = await render(element, { plainText: true });
  return { html, text };
}
