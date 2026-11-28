type Integrity = 'unverified' | 'verified' | 'failed';

export type PayloadField = [
  label: string,
  value: string | false | null | undefined,
];

export interface VhfPayloadInput {
  label: string;
  /** Joined application text, with the transport header and sublabel removed. */
  body: string;
  receivedAt: string;
  sublabel?: string;
  header?: { sequence: string; flight: string; envelope: string };
  missingStart?: boolean;
  more?: boolean;
}

export interface PayloadDetails {
  type: string;
  title: string;
  fields?: PayloadField[];
  integrity?: Integrity;
  protocol?: string | null;
  positionContext?: string[];
}

export interface VhfPayloadResult {
  type: string;
  title: string;
  fields: [string, string][];
  integrity: Integrity;
  protocol: string | null;
  source: string | null;
  positionContext?: string[];
}
