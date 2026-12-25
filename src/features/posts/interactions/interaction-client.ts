import type { QueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { createBatchSigner } from '@/features/media/storage-signed-url';
import { profileAvatarBucket } from '@/features/profile/profile-avatar';
import { requireSupabase } from '@/lib/supabase/client';
import type { Database } from '@/types/database';
import { type InteractionRpc, probeInteractions } from './interaction-rpc';
import { interactionsFor } from './interaction-state';

function transport(userId: string): InteractionRpc {
  return async (name, args, signal) => {
    const client = requireSupabase();
    const {
      data: { session },
      error: authError,
    } = await client.auth.getSession();
    if (authError) throw authError;
    if (signal.aborted || session?.user.id !== userId)
      throw Object.assign(new Error('Interaction session expired'), {
        status: 401,
      });
    const { data, error, status } = await client
      .rpc(name, args)
      .abortSignal(signal);
    if (error) {
      if (status === 401 && !signal.aborted) {
        const current = await client.auth.getSession();
        if (
          !signal.aborted &&
          current.data.session?.access_token === session.access_token
        ) {
          // Use the existing Supabase auth listener. Do not replay this mutation.
          await client.auth.refreshSession(session).catch(() => undefined);
        }
      }
      throw Object.assign(error, { status });
    }
    return data as Database['public']['Functions'][typeof name]['Returns'];
  };
}

export function probeJournalInteractions(client: QueryClient, userId: string) {
  return probeInteractions(client, userId, transport(userId));
}

export function getJournalInteractions(
  client: QueryClient,
  userId: string,
  petId: string,
) {
  return interactionsFor(client, userId, petId, {
    rpc: transport(userId),
    uuid: randomUUID,
    sign: createBatchSigner(profileAvatarBucket),
  });
}
