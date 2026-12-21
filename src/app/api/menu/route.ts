import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getDefaultRestaurant } from '@/lib/serializers';
import { toNumber } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const restaurant = await getDefaultRestaurant();
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const includeUnavailable = req.nextUrl.searchParams.get('includeUnavailable') === '1';

    const categories = await prisma.menuCategory.findMany({
      where: {
        restaurantId: restaurant.id,
        ...(includeUnavailable ? {} : { isActive: true }),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        items: {
          where: includeUnavailable ? {} : {},
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
      },
    });

    return NextResponse.json({
      categories: categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        items: cat.items
          .filter((item) => includeUnavailable || item.isAvailable)
          .map((item) => ({
            id: item.id,
            categoryId: item.categoryId,
            categoryName: cat.name,
            name: item.name,
            description: item.description,
            price: toNumber(item.price),
            imageUrl: item.imageUrl,
            isVeg: item.isVeg,
            spiceLevel: item.spiceLevel,
            isAvailable: item.isAvailable,
            isFeatured: item.isFeatured,
            prepTimeMins: item.prepTimeMins,
            sortOrder: item.sortOrder,
          })),
      })),
    });
  } catch (err) {
    console.error('GET /api/menu error:', err);
    return NextResponse.json({ error: 'Failed to load menu' }, { status: 500 });
  }
}
