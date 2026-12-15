import FrontSettings from './front'
import GeneralSettings from './general'
import SecuritySettings from './security'
import StorageCleanup from './storage'
import { AdminPageHeader } from '@/components/shared/admin/page-header'
import { useEditingFront } from '@/hooks/use-editing-front'

export default function Settings({ email }: { email: string }) {
  const { slug, isMain, name } = useEditingFront()
  if (!isMain) {
    return (
      <div className="max-w-5xl">
        <AdminPageHeader
          title="Settings"
          description={`How the ${name} front presents you. Your password and file clean-up are on Settings with Main chosen.`}
        />
        {/* Keyed by front, so the form starts again from the chosen front's values. */}
        <FrontSettings key={slug} slug={slug} />
      </div>
    )
  }
  return (
    <div className="max-w-5xl">
      <AdminPageHeader title="Settings" description="Your identity, contact details, links, résumé and what shows on the website." />
      <GeneralSettings />
      <div className="mt-12 border-t border-line pt-10">
        <SecuritySettings email={email} />
      </div>
      <div className="mt-8">
        <StorageCleanup />
      </div>
    </div>
  )
}
