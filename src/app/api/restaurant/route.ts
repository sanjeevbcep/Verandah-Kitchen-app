import { NextResponse } from 'next/server';
import { getDefaultRestaurant, serializeRestaurant } from '@/lib/serializers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not configured. Run database seed.' }, { status: 404 });
    }
    return NextResponse.json({ restaurant: serializeRestaurant(restaurant) });
  } catch (err) {
    console.error('GET /api/restaurant error:', err);
    return NextResponse.json({ error: 'Database unavailable' }, { status: 500 });
  }
}
