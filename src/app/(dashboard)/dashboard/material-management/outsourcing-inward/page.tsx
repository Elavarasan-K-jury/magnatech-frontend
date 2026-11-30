import { redirect } from 'next/navigation'

export default function OutsourcingInwardRedirectPage() {
  redirect('/dashboard/material-management/material-inward?tab=outsourcing')
}
