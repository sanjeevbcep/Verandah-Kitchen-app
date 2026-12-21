import 'dotenv/config';
import { PrismaClient, SpiceLevel, StaffRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

function deterministicToken(tableNumber: number): string {
  return crypto
    .createHash('sha256')
    .update(`verandah-table-${tableNumber}-qr`)
    .digest('hex')
    .slice(0, 12);
}

async function main() {
  console.log('Seeding The Verandah Kitchen...');

  // 1. Restaurant profile
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'the-verandah-kitchen' },
    update: {},
    create: {
      name: 'The Verandah Kitchen',
      slug: 'the-verandah-kitchen',
      tagline: 'Seasonal Indian plates, wood-fired breads & garden spirits',
      address: '42 Lavelle Courtyard, Indiranagar, Bengaluru 560038',
      phone: '+91 80 4123 7890',
      email: 'hello@verandah.local',
      currencySymbol: '₹',
      taxRate: 5.0,
      serviceChargeRate: 0.0,
      openingHours: 'Daily · 12:00 PM – 11:30 PM',
    },
  });

  // 2. Staff accounts (Admin, Waiter, Kitchen)
  const staffMembers = [
    {
      name: 'Meera Nair',
      email: 'admin@verandah.local',
      phone: '9800000001',
      password: 'admin123',
      role: StaffRole.ADMIN,
    },
    {
      name: 'Rohan Sharma',
      email: 'waiter@verandah.local',
      phone: '9800000002',
      password: 'staff123',
      role: StaffRole.WAITER,
    },
    {
      name: 'Chef Vikram Rao',
      email: 'kitchen@verandah.local',
      phone: '9800000003',
      password: 'kitchen123',
      role: StaffRole.KITCHEN,
    },
    {
      name: 'Ananya Das',
      email: 'ananya@verandah.local',
      phone: '9800000004',
      password: 'staff123',
      role: StaffRole.WAITER,
    },
  ];

  for (const member of staffMembers) {
    const passwordHash = await bcrypt.hash(member.password, 10);
    await prisma.staff.upsert({
      where: { email: member.email },
      update: { name: member.name, role: member.role, isActive: true },
      create: {
        restaurantId: restaurant.id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        passwordHash,
        role: member.role,
        isActive: true,
      },
    });
  }

  // 3. 20 Restaurant Tables
  const sections = [
    { range: [1, 8], name: 'Main Hall', cap: (n: number) => (n <= 4 ? 2 : n <= 6 ? 4 : 6) },
    { range: [9, 14], name: 'Garden Patio', cap: (n: number) => (n % 2 === 0 ? 4 : 2) },
    { range: [15, 18], name: 'Courtyard', cap: () => 4 },
    { range: [19, 20], name: 'Private Alcove', cap: () => 8 },
  ];

  for (let i = 1; i <= 20; i++) {
    const section = sections.find((s) => i >= s.range[0] && i <= s.range[1]) ?? sections[0];
    await prisma.restaurantTable.upsert({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: i,
        },
      },
      update: {},
      create: {
        restaurantId: restaurant.id,
        tableNumber: i,
        label: `Table ${i}`,
        capacity: section.cap(i),
        section: section.name,
        qrToken: deterministicToken(i),
        status: 'AVAILABLE',
        isActive: true,
      },
    });
  }

  // 4. Menu Categories & Dishes
  const categoriesData = [
    {
      name: 'Small Plates & Starters',
      description: 'Charcoal-grilled bites and crisp seasonal plates to begin.',
      sortOrder: 1,
      items: [
        {
          name: 'Paneer Tikka',
          description: 'Clay-oven cottage cheese marinated in hung curd, Kashmiri chilli, and toasted carom.',
          price: 280,
          imageUrl: '/images/dishes/paneer-tikka.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MEDIUM,
          isFeatured: true,
          prepTimeMins: 14,
        },
        {
          name: 'Crispy Lotus Stem',
          description: 'Thinly sliced lotus stem tossed with honey-chilli glaze, sesame, and scallions.',
          price: 240,
          imageUrl: '/images/dishes/lotus-stem.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MEDIUM,
          isFeatured: false,
          prepTimeMins: 12,
        },
        {
          name: 'Malabar Pepper Chicken',
          description: 'Curry leaf and cracked Tellicherry pepper seared free-range chicken morsels.',
          price: 340,
          imageUrl: '/images/dishes/pepper-chicken.svg',
          isVeg: false,
          spiceLevel: SpiceLevel.HOT,
          isFeatured: true,
          prepTimeMins: 16,
        },
        {
          name: 'Dahi Puri Chaat',
          description: 'Crisp semolina shells filled with spiced potato, sweet yoghurt, and tamarind chutney.',
          price: 190,
          imageUrl: '/images/dishes/dahi-puri.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 8,
        },
      ],
    },
    {
      name: 'Mains & Curries',
      description: 'Slow-simmered regional gravies designed for sharing at the table.',
      sortOrder: 2,
      items: [
        {
          name: 'Dal Verandah',
          description: '24-hour slow-cooked black urad lentils finished with cultured butter and tomato confit.',
          price: 320,
          imageUrl: '/images/dishes/dal-verandah.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: true,
          prepTimeMins: 12,
        },
        {
          name: 'Smoked Butter Chicken',
          description: 'Char-grilled chicken thigh in velvety makhani tomato gravy with kasuri methi.',
          price: 390,
          imageUrl: '/images/dishes/butter-chicken.svg',
          isVeg: false,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: true,
          prepTimeMins: 18,
        },
        {
          name: 'Palak Paneer',
          description: 'Blanched heirloom spinach puree folded with house-made paneer and garlic tadka.',
          price: 310,
          imageUrl: '/images/dishes/palak-paneer.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 15,
        },
        {
          name: 'Awadhi Subz Biryani',
          description: 'Fragrant aged basmati layered with saffron, mint, fried shallots, and seasonal vegetables.',
          price: 350,
          imageUrl: '/images/dishes/biryani.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MEDIUM,
          isFeatured: true,
          prepTimeMins: 20,
        },
        {
          name: 'Lamb Rogan Josh',
          description: 'Slow-braised Kashmiri lamb shoulder in aromatic fennel and dried ginger jus.',
          price: 480,
          imageUrl: '/images/dishes/rogan-josh.svg',
          isVeg: false,
          spiceLevel: SpiceLevel.MEDIUM,
          isFeatured: false,
          prepTimeMins: 22,
        },
      ],
    },
    {
      name: 'Breads & Rice',
      description: 'Hand-stretched flatbreads blistered in our charcoal tandoor.',
      sortOrder: 3,
      items: [
        {
          name: 'Garlic Naan',
          description: 'Leavened tandoor flatbread brushed with roasted garlic butter and fresh coriander.',
          price: 75,
          imageUrl: '/images/dishes/garlic-naan.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: true,
          prepTimeMins: 8,
        },
        {
          name: 'Tandoori Roti',
          description: 'Wholesome stone-ground wheat flatbread finished crisp in the clay oven.',
          price: 45,
          imageUrl: '/images/dishes/tandoori-roti.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 6,
        },
        {
          name: 'Truffle Cheese Kulcha',
          description: 'Soft stuffed kulcha with aged cheddar, green chilli, and a whisper of truffle oil.',
          price: 145,
          imageUrl: '/images/dishes/cheese-kulcha.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 10,
        },
        {
          name: 'Jeera Basmati Rice',
          description: 'Steamed long-grain basmati tempered with toasted cumin seeds and ghee.',
          price: 180,
          imageUrl: '/images/dishes/jeera-rice.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 10,
        },
      ],
    },
    {
      name: 'Drinks & Refreshers',
      description: 'House-churned lassis, cold botanical infusions, and spiced coolers.',
      sortOrder: 4,
      items: [
        {
          name: 'Mango Lassi',
          description: 'Alphonso mango blended with thick house-set yoghurt and green cardamom.',
          price: 140,
          imageUrl: '/images/dishes/mango-lassi.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: true,
          prepTimeMins: 5,
        },
        {
          name: 'Kokum Mint Cooler',
          description: 'Tangy Konkan kokum reduction muddled with fresh mint and sparkling water.',
          price: 120,
          imageUrl: '/images/dishes/kokum-cooler.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 5,
        },
        {
          name: 'Masala Chai',
          description: 'Assam leaf tea simmered with crushed ginger, cinnamon, cloves, and fresh milk.',
          price: 90,
          imageUrl: '/images/dishes/masala-chai.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 6,
        },
        {
          name: 'Filter Cold Coffee',
          description: 'Chikmagalur decoction whipped over chilled milk and palm jaggery.',
          price: 160,
          imageUrl: '/images/dishes/cold-coffee.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 5,
        },
      ],
    },
    {
      name: 'Desserts',
      description: 'Warm nostalgic sweets with a refined contemporary finish.',
      sortOrder: 5,
      items: [
        {
          name: 'Warm Gulab Jamun',
          description: 'Caramelized milk dumplings steeped in saffron-rose syrup with pistachio dust.',
          price: 165,
          imageUrl: '/images/dishes/gulab-jamun.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: true,
          prepTimeMins: 8,
        },
        {
          name: 'Cardamom Panna Cotta',
          description: 'Silky cream custard infused with green cardamom and roasted berry compote.',
          price: 220,
          imageUrl: '/images/dishes/panna-cotta.svg',
          isVeg: true,
          spiceLevel: SpiceLevel.MILD,
          isFeatured: false,
          prepTimeMins: 5,
        },
      ],
    },
  ];

  for (const cat of categoriesData) {
    const category = await prisma.menuCategory.upsert({
      where: {
        restaurantId_name: {
          restaurantId: restaurant.id,
          name: cat.name,
        },
      },
      update: { description: cat.description, sortOrder: cat.sortOrder },
      create: {
        restaurantId: restaurant.id,
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });

    for (let idx = 0; idx < cat.items.length; idx++) {
      const item = cat.items[idx];
      const existing = await prisma.menuItem.findFirst({
        where: { restaurantId: restaurant.id, name: item.name },
      });
      if (!existing) {
        await prisma.menuItem.create({
          data: {
            restaurantId: restaurant.id,
            categoryId: category.id,
            name: item.name,
            description: item.description,
            price: item.price,
            imageUrl: item.imageUrl,
            isVeg: item.isVeg,
            spiceLevel: item.spiceLevel,
            isFeatured: item.isFeatured,
            prepTimeMins: item.prepTimeMins,
            sortOrder: idx + 1,
            isAvailable: true,
          },
        });
      }
    }
  }

  // 5. Sample historical closed bill so Admin reports & Staff Closed Bills aren't empty on first boot
  const existingBill = await prisma.bill.findFirst({ where: { billNumber: 'BILL-1001' } });
  if (!existingBill) {
    const table12 = await prisma.restaurantTable.findFirst({
      where: { restaurantId: restaurant.id, tableNumber: 12 },
    });
    const waiter = await prisma.staff.findFirst({ where: { email: 'waiter@verandah.local' } });
    const paneer = await prisma.menuItem.findFirst({ where: { restaurantId: restaurant.id, name: 'Paneer Tikka' } });
    const naan = await prisma.menuItem.findFirst({ where: { restaurantId: restaurant.id, name: 'Garlic Naan' } });
    const lassi = await prisma.menuItem.findFirst({ where: { restaurantId: restaurant.id, name: 'Mango Lassi' } });

    if (table12 && paneer && naan && lassi) {
      const host = await prisma.customer.upsert({
        where: { phone: '9988776655' },
        update: {},
        create: { phone: '9988776655', name: 'Priya Menon' },
      });
      const guest = await prisma.customer.upsert({
        where: { phone: '9988776644' },
        update: {},
        create: { phone: '9988776644', name: 'Arjun Patel' },
      });

      const startedAt = new Date(Date.now() - 1000 * 60 * 110);
      const closedAt = new Date(Date.now() - 1000 * 60 * 40);

      const session = await prisma.tableSession.create({
        data: {
          restaurantId: restaurant.id,
          tableId: table12.id,
          joinCode: '4821',
          status: 'CLOSED',
          hostCustomerId: host.id,
          startedAt,
          closedAt,
          members: {
            create: [
              { customerId: host.id, role: 'HOST', displayName: host.name },
              { customerId: guest.id, role: 'MEMBER', displayName: guest.name },
            ],
          },
        },
      });

      const order = await prisma.order.create({
        data: {
          restaurantId: restaurant.id,
          sessionId: session.id,
          tableId: table12.id,
          customerId: host.id,
          status: 'SERVED',
          totalAmount: 925,
          confirmedById: waiter?.id,
          confirmedAt: new Date(startedAt.getTime() + 1000 * 60 * 4),
          preparedAt: new Date(startedAt.getTime() + 1000 * 60 * 10),
          readyAt: new Date(startedAt.getTime() + 1000 * 60 * 24),
          servedAt: new Date(startedAt.getTime() + 1000 * 60 * 28),
          createdAt: startedAt,
          items: {
            create: [
              { menuItemId: paneer.id, dishName: paneer.name, quantity: 2, unitPrice: 280, lineTotal: 560 },
              { menuItemId: naan.id, dishName: naan.name, quantity: 3, unitPrice: 75, lineTotal: 225 },
              { menuItemId: lassi.id, dishName: lassi.name, quantity: 1, unitPrice: 140, lineTotal: 140 },
            ],
          },
        },
      });

      const bill = await prisma.bill.create({
        data: {
          billNumber: 'BILL-1001',
          restaurantId: restaurant.id,
          sessionId: session.id,
          tableId: table12.id,
          tableNumber: table12.tableNumber,
          hostName: host.name,
          subtotal: 925,
          taxRate: 5.0,
          taxAmount: 46.26,
          serviceChargeRate: 0,
          serviceChargeAmount: 0,
          totalAmount: 971.26,
          itemCount: 6,
          status: 'PAID',
          closedById: waiter?.id,
          closedAt,
        },
      });

      await prisma.payment.create({
        data: {
          billId: bill.id,
          amount: 971.26,
          method: 'UPI',
          status: 'COMPLETED',
          reference: `UPI-${order.orderNumber}`,
          paidAt: closedAt,
        },
      });
    }
  }

  console.log('Seed completed successfully.');
  console.log('Demo logins:');
  console.log('  Admin:   admin@verandah.local / admin123');
  console.log('  Waiter:  waiter@verandah.local / staff123');
  console.log('  Kitchen: kitchen@verandah.local / kitchen123');
  console.log('  Demo Customer OTP: 123456');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
