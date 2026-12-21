import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { prisma } from '@/lib/prisma';
import { getDefaultRestaurant } from '@/lib/serializers';

export async function GET(
  req: NextRequest,
  { params }: { params: { tableNumber: string } }
) {
  try {
    const tableNum = parseInt(params.tableNumber, 10);
    if (!Number.isFinite(tableNum) || tableNum <= 0) {
      return NextResponse.json({ error: 'Invalid table number' }, { status: 400 });
    }

    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const table = await prisma.restaurantTable.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: tableNum,
        },
      },
    });

    if (!table) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      `${req.nextUrl.protocol}//${req.nextUrl.host}`;
    const url = `${origin.replace(/\/$/, '')}/t/${table.tableNumber}?token=${table.qrToken}`;

    const format = req.nextUrl.searchParams.get('format') || 'json';

    if (format === 'svg') {
      const svg = await QRCode.toString(url, {
        type: 'svg',
        margin: 2,
        width: 320,
        color: { dark: '#1B4332', light: '#FFFDFA' },
      });
      return new NextResponse(svg, {
        headers: {
          'Content-Type': 'image/svg+xml',
          'Cache-Control': 'no-store',
        },
      });
    }

    const dataUrl = await QRCode.toDataURL(url, {
      margin: 2,
      width: 480,
      color: { dark: '#1B4332', light: '#FFFDFA' },
    });

    return NextResponse.json({
      tableNumber: table.tableNumber,
      label: table.label,
      section: table.section,
      url,
      dataUrl,
    });
  } catch (err) {
    console.error('QR generation error:', err);
    return NextResponse.json({ error: 'Failed to generate QR code' }, { status: 500 });
  }
}
