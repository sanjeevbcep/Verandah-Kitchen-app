import { redirect } from 'next/navigation';

export default function LegacyTableRedirect({
  params,
}: {
  params: { tableNumber: string };
}) {
  redirect(`/t/${params.tableNumber}`);
}
