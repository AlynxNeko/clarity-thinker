"use client";

import { ApiKeysForm } from "@/components/settings/ApiKeysForm";
import { PillarsManager } from "@/components/settings/PillarsManager";
import { BrandVoicePanel } from "@/components/settings/BrandVoicePanel";
import { RepurposePrefsForm } from "@/components/settings/RepurposePrefs";
import { NotionInitButton } from "@/components/settings/NotionInitButton";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <h2 className="text-xs font-semibold tracking-widest uppercase text-gray-400 mb-4">
        {title}
      </h2>
      <div className="bg-white border border-gray-200 rounded p-5">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-lg font-semibold text-gray-900 mb-8">Settings</h1>

      <Section title="API Keys">
        <ApiKeysForm />
      </Section>

      <Section title="Notion">
        <NotionInitButton />
      </Section>

      <Section title="Content Pillars">
        <PillarsManager />
      </Section>

      <Section title="Brand Voice">
        <BrandVoicePanel />
      </Section>

      <Section title="Repurposing Preferences">
        <RepurposePrefsForm />
      </Section>
    </div>
  );
}
