import { NextRequest } from 'next/server';
import { calculateCreditCost, type JobType, type VideoResolution } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      jobType: JobType;
      modelSlug?: string;
      durationSeconds?: number;
      resolution?: VideoResolution;
      sceneCount?: number;
      characterCount?: number;
    };
    const pricing = calculateCreditCost(body);
    return jsonOk({ pricing });
  } catch (err) {
    return jsonError(err);
  }
}
