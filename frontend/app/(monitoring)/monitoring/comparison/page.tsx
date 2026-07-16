import { redirect } from 'next/navigation'

export default function ComparisonPage() {
  redirect('/monitoring/trends?mode=compare')
}
