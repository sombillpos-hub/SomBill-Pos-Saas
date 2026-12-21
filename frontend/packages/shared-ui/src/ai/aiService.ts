import { supabase } from '@sombill/api-client/supabase';

/**
 * Subscription readiness config:
 * - While `freeLaunchMode` is true, all AI Pro modules run free for every workspace
 *   with a clean "AI PRO · FREE" badge so clients experience the value before paid tiers activate.
 */
export const SOMBILL_AI_PLAN = {
  freeLaunchMode: true,
  badge: 'AI PRO · FREE',
  requiredPlanWhenPaid: 'growth' as const,
};

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ScannedMenuItem {
  category: string;
  name: string;
  price: number;
  description: string;
}

export interface FraudAnomaly {
  severity: 'low' | 'medium' | 'high';
  title: string;
  detail: string;
  action: string;
}

export interface FraudBriefResult {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high';
  headline: string;
  anomalies: FraudAnomaly[];
  executiveBrief: string;
}

export interface UpsellSuggestion {
  id: string;
  reason: string;
}

async function invokeAi<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('sombill-ai', { body });
  if (error) throw new Error(error.message || 'SomBill AI request failed.');
  const res = data as (T & { ok?: boolean; error?: string }) | null;
  if (!res || res.error) throw new Error(res?.error || 'SomBill AI returned an unexpected error.');
  return res;
}

export async function askAiCopilot(params: {
  restaurantId?: string;
  organizationId?: string;
  prompt: string;
  history?: AiChatMessage[];
}): Promise<string> {
  const res = await invokeAi<{ reply: string }>({
    action: 'copilot',
    restaurantId: params.restaurantId,
    organizationId: params.organizationId,
    prompt: params.prompt,
    history: params.history ?? [],
  });
  return res.reply;
}

export async function scanMenuPhoto(params: {
  restaurantId: string;
  imageBase64: string;
  mimeType: string;
}): Promise<ScannedMenuItem[]> {
  const res = await invokeAi<{ items: ScannedMenuItem[] }>({
    action: 'scan_menu',
    restaurantId: params.restaurantId,
    imageBase64: params.imageBase64,
    mimeType: params.mimeType,
  });
  return res.items ?? [];
}

export async function runAiFraudBrief(params: {
  restaurantId?: string;
  organizationId?: string;
  lang?: 'so' | 'en';
}): Promise<FraudBriefResult> {
  return invokeAi<FraudBriefResult>({
    action: 'fraud_brief',
    restaurantId: params.restaurantId,
    organizationId: params.organizationId,
    lang: params.lang ?? 'so',
  });
}

export async function fetchAiUpsell(params: {
  restaurantId: string;
  cartNames: string[];
  candidates: Array<{ id: string; name: string; price: number; category?: string }>;
}): Promise<UpsellSuggestion[]> {
  const res = await invokeAi<{ suggestions: UpsellSuggestion[] }>({
    action: 'upsell',
    restaurantId: params.restaurantId,
    cartNames: params.cartNames,
    candidates: params.candidates,
  });
  return res.suggestions ?? [];
}
