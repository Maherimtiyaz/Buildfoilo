"use client";

import * as Accordion from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";

export const FAQ_ITEMS = [
  {
    q: "What GitHub permissions does Buildfolio need?",
    a: "By default only read:user and user:email — enough to read your profile and public repositories. Private repositories require GitHub's repo scope, which we only request if you explicitly tick “Include private repositories”. You can disconnect at any time; we revoke the grant and delete the stored token.",
  },
  {
    q: "Does the AI read my whole codebase?",
    a: "No. Buildfolio selects package manifests, configuration, CI files and a handful of entry-point excerpts under strict size limits. .env files, keys, credentials, dependencies, build output and binaries are always excluded, and anything that looks like a secret is redacted before it is stored or sent.",
  },
  {
    q: "Will it make things up about my projects?",
    a: "The analysis is instructed never to invent users, revenue, performance numbers, team size or contributions. Each claim is labelled verified or inferred with the evidence behind it, and anything unsupported is left empty for you to fill in. You review and edit everything before it's public.",
  },
  {
    q: "What happens if I edit a section and then regenerate?",
    a: "Your edits win. Regenerated text for a section you've changed is offered as a suggestion you can accept or dismiss — it never overwrites your words silently.",
  },
  {
    q: "Do the technology charts show my skill level?",
    a: "No. They show where technologies were detected across your projects. Language bytes and dependency lists don't measure proficiency, so we never label them that way. You choose which technologies to highlight.",
  },
  {
    q: "What does portfolio analytics collect?",
    a: "Aggregate page views, project views and the referring website's hostname. No IP addresses, user agents, cookies or full URLs are stored, and browsers sending Do Not Track or Global Privacy Control are not counted.",
  },
];

export function Faq() {
  return (
    <Accordion.Root type="single" collapsible className="divide-y divide-border rounded-2xl border border-border bg-bg-elevated">
      {FAQ_ITEMS.map((item, i) => (
        <Accordion.Item key={item.q} value={`item-${i}`}>
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left font-medium hover:text-accent">
              {item.q}
              <ChevronDown className="size-4 shrink-0 text-fg-subtle transition-transform group-data-[state=open]:rotate-180" />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="px-6 pb-5 text-sm leading-relaxed text-fg-muted">{item.a}</Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
