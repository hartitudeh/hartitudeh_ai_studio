import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { z } from 'zod';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

const BrandKitSchema = z.object({
  name: z.string().min(2).max(120),
  logoUrl: z.string().url().optional().nullable(),
  primaryColor: z.string().default('#6366F1'),
  secondaryColor: z.string().default('#0F172A'),
  accentColor: z.string().default('#F59E0B'),
  fontFamily: z.string().default('Inter'),
  tagline: z.string().max(240).optional().nullable(),
  brandVoice: z.string().max(500).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const res = await query('SELECT * FROM brand_kits WHERE user_id = $1 ORDER BY created_at DESC', [
      user.id,
    ]);
    return jsonOk({ brandKits: res.rows });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = BrandKitSchema.parse(await req.json());
    const res = await query(
      `INSERT INTO brand_kits (user_id, name, logo_url, primary_color, secondary_color, accent_color, font_family, tagline, brand_voice)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        user.id,
        body.name,
        body.logoUrl ?? null,
        body.primaryColor,
        body.secondaryColor,
        body.accentColor,
        body.fontFamily,
        body.tagline ?? null,
        body.brandVoice ?? null,
      ]
    );
    return jsonOk({ brandKit: res.rows[0] }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
