import { CustomerApp } from '@/components/customer/CustomerApp';

export default function TableOrderPage({
  params,
}: {
  params: { tableNumber: string };
}) {
  const num = parseInt(params.tableNumber, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 p-6 text-center">
        <div className="card max-w-sm p-6">
          <h1 className="font-serif text-2xl font-semibold text-forest-900">Invalid Table QR</h1>
          <p className="mt-2 text-sm text-stone-600">
            This table link does not appear valid. Please scan the QR standee on your table again.
          </p>
        </div>
      </div>
    );
  }
  return <CustomerApp tableNumber={num} />;
}
