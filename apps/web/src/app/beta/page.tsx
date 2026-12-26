import Link from 'next/link';
import { Brand } from '@/components/ui/common';
import { demo } from '@/lib/server';
export const dynamic = 'force-dynamic';
export default function Beta() {
  return (
    <main className="stack" style={{ maxWidth: 800, margin: '40px auto', padding: '0 20px' }}>
      <Brand />
      <h1>Using AutoApply AI</h1>
      <section className="panel inset stack">
        <h2>Beta access</h2>
        <p>
          {demo
            ? 'This site is a local demonstration with fictional listings and simulated submissions. Use sample information only.'
            : 'This private beta supports manual job import and reviewed applications. Your administrator enables individual provider connections.'}
        </p>
        <p>
          There is no payment required. Check Feedback inside your account for support and optional
          analytics.
        </p>
        <Link href="/register">Register for {demo ? 'the demo' : 'beta access'} →</Link>
      </section>
      <section id="privacy" className="panel inset stack">
        <h2>Privacy notice</h2>
        <p>
          We use your profile, preferences, documents, applications, interview details and chosen email
          headers, assistant history, public hiring contacts and outreach drafts to operate your
          workspace. Uploaded résumés are processed for text. Profile and document data are kept in the
          application database until deleted. Signing out of a demo leaves its data stored.
        </p>
        <p>
          Depending on configuration, generation and coaching can share questions, profile facts, match
          summaries and job text with OpenAI. An approved provider may receive selected PDFs and answers
          when you confirm a submission. Connecting Gmail is optional. You choose which headers to save.
          No mailbox password is requested.
        </p>
        <p>
          Administrators see operational information and comments you submit. Optional analytics can be
          withdrawn on the Feedback page. Export or delete your account in Settings. Backups and records
          held by other providers may have separate retention periods.
        </p>
        <p>
          For an access, correction, deletion or privacy concern, use Support in Feedback or contact your
          beta operator. Do not send passwords, documents or private messages in feedback.
        </p>
      </section>
      <section id="terms" className="panel inset stack">
        <h2>Beta terms</h2>
        <p>
          Use the service only for your own authorized job search. Review facts, application answers,
          documents and external links before acting. Never use automation to bypass access controls or
          send unsolicited bulk messages.
        </p>
        <p>
          Listings can change. Match estimates and generated drafts may contain errors. No interview,
          placement or employer endorsement is guaranteed. You decide when to apply. External providers
          have their own terms.
        </p>
      </section>
      <section className="panel inset stack" id="support">
        <h2>Contact & support</h2>
        <p>
          Choose Support in your account to report a problem. Include the screen and action without
          identifying information. Review the response status under Your feedback.
        </p>
        <Link href="/feedback">Open feedback and support</Link>
        {process.env.SUPPORT_EMAIL && (
          <a href={'mailto:' + process.env.SUPPORT_EMAIL}>{process.env.SUPPORT_EMAIL}</a>
        )}
      </section>
      <Link href="/">Return home</Link>
    </main>
  );
}
