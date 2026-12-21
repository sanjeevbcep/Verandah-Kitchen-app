export interface RestaurantDTO {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  currencySymbol: string;
  taxRate: number;
  serviceChargeRate: number;
  openingHours: string | null;
}

export interface TableDTO {
  id: string;
  tableNumber: number;
  label: string;
  capacity: number;
  section: string;
  qrToken: string;
  status: 'AVAILABLE' | 'ACTIVE';
  isActive: boolean;
  activeSession?: {
    id: string;
    joinCode: string;
    dinerCount: number;
    hostName: string;
    startedAt: string;
    runningTotal: number;
    pendingOrderCount: number;
    outstandingOrderCount: number;
    servedOrderCount: number;
  } | null;
}

export interface MenuCategoryDTO {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  items: MenuItemDTO[];
}

export interface MenuItemDTO {
  id: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isVeg: boolean;
  spiceLevel: 'MILD' | 'MEDIUM' | 'HOT';
  isAvailable: boolean;
  isFeatured: boolean;
  prepTimeMins: number;
  sortOrder: number;
}

export interface CartItemDTO {
  id: string;
  menuItemId: string;
  quantity: number;
  notes: string | null;
  menuItem: {
    id: string;
    name: string;
    price: number;
    imageUrl: string | null;
    isVeg: boolean;
    isAvailable: boolean;
  };
  lineTotal: number;
}

export interface OrderItemDTO {
  id: string;
  menuItemId: string | null;
  dishName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  notes: string | null;
}

export interface OrderDTO {
  id: string;
  orderNumber: number;
  sessionId: string;
  tableId: string;
  tableNumber: number;
  tableLabel: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  status: 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'SERVED' | 'REJECTED';
  notes: string | null;
  totalAmount: number;
  rejectionReason: string | null;
  createdAt: string;
  confirmedAt: string | null;
  preparedAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  rejectedAt: string | null;
  items: OrderItemDTO[];
}

export interface SessionMemberDTO {
  id: string;
  customerId: string;
  role: 'HOST' | 'MEMBER';
  displayName: string;
  phone: string;
  joinedAt: string;
}

export interface BillDTO {
  id: string;
  billNumber: string;
  sessionId: string;
  tableNumber: number;
  hostName: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  serviceChargeRate: number;
  serviceChargeAmount: number;
  totalAmount: number;
  itemCount: number;
  status: 'FINALIZED' | 'PAID';
  closedAt: string;
  closedByName?: string | null;
  items?: Array<{
    dishName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    dinerName: string;
    orderNumber: number;
  }>;
  rejectedCount?: number;
  payments?: Array<{
    id: string;
    amount: number;
    method: 'CASH' | 'CARD' | 'UPI';
    status: 'PENDING' | 'COMPLETED';
    reference: string | null;
    paidAt: string;
  }>;
}

export interface StaffDTO {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'WAITER' | 'KITCHEN' | 'ADMIN';
  isActive: boolean;
  createdAt: string;
}

export interface SavedDinerIdentity {
  customerId: string;
  phone: string;
  name: string;
  token: string;
}
