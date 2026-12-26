# Career tools

Start with **Try the demo** on [AutoApply AI](http://localhost:3001). The fictional dataset works without credentials.

## Companies and opportunity ranking

Search **Companies** by name, technology, location or configured sector. Follow an employer to get a notification when a discovery run adds its next listing. The follow button does not itself schedule polling. Use **Automation** to select a source and frequency. Discovery recommends roles. Copilot additionally prepares up to three eligible applications per run for review. The Autopilot panel previews a policy only. Each submission still requires approval.

The directory includes configured boards and companies in your private listings. Matching compares available evidence, including target role words, skills, tools, experience, education, location, work arrangement, salary and notice. The minimum salary field takes annual currency units, so enter 600000 for ₹6 lakh per year. The partner adapter accepts salaryLpa in lakh INR and noticeDays in days. Mismatched currencies and missing criteria do not contribute to the score. The dashboard highlights recurring gaps. Demo example scores are illustrative until analyzed.

## Job feeds are not personal account connections

The current release does not connect to personal LinkedIn, Naukri or Glassdoor accounts, import private profile data from them, or store those account credentials. A LinkedIn URL in your profile is contact information only. Discovery uses operator-configured authorized employer boards and partner feeds; LinkedIn/Naukri search connectors are available only when an operator enables a permitted source. There is no built-in Glassdoor connector. For other listings, import the job details and its public HTTPS URL. Match scores use the profile and preferences you enter in AutoApply. Use **Open listing to apply** to continue on the source site; you review and submit the application yourself.

## Authorized employer boards

For a separate live environment, follow [deployment](../runbooks/DEPLOYMENT.md). Apply migrations including 010 with `npm run db:migrate`. Set CAREER_BOARDS on both the orchestrator and worker using operator-approved companies only. Replace the example slugs and names with actual authorized values.

```dotenv
CAREER_BOARDS='[{"company":"Example One","type":"Product","provider":"Greenhouse","slug":"example-one"},{"company":"Example Two","type":"Startup","provider":"Lever","slug":"example-two"}]'
```

Use up to ten unique boards with distinct provider and company labels. Restart services after configuration. Select an individual board or **All employer boards** in Discover Jobs or Automation. The connectors use [Greenhouse Job Board](https://developers.greenhouse.io/job-board.html) and [Lever postings](https://github.com/lever/postings-api) on fixed provider hosts. Lever currently uses the global endpoint. Company-board applications require manual completion. A successful refresh flags missing posting IDs as stale and restores returning IDs. Failed requests do not close listings. Board refreshes check availability, without rewriting previously saved descriptions. Review the original posting before applying.

## Application Copilot

Open **Application Copilot** and download the ZIP. Extract it and choose **Load unpacked** in your Chromium browser's extension manager with developer mode enabled. The source is also available in apps/copilot. Review and copy your contact details, open a supported Greenhouse or Lever form, click the extension, paste the details and click **Fill empty fields**. Clear the clipboard after use. The extension reads the active page only on request, has no network client and stores no profile. It skips existing answers and does not submit. Custom labels and embedded forms may need manual entry.

## Career Inbox

Preview fictional messages or add a sender and subject manually. Track individual headers, confirm any suggested application link, set a follow-up date and save. Follow-ups create in-app reminders. Drafts are editable text for copying. No emails are sent. Classification uses subject keywords and can be wrong. The application status changes only when you update it.

For live Gmail previews, enable Gmail API on an approved Google Cloud project. Register a web OAuth client with the exact authorized JavaScript origin and configure GMAIL_CLIENT_ID on the orchestrator. Google sign-in is separate. Follow [Google's token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model) and complete any required OAuth verification before offering access to others.

The browser asks for gmail.readonly access and searches up to 15 recent hiring-related messages from 30 days using [message list](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list). It retrieves [metadata](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get) for those messages. The token remains in browser memory. Only selected headers, message IDs, timestamps, classification and chosen links are saved. Remove an entry to delete the local record. Revoke the Google app grant in your Google Account if desired. No background sync runs.

## Verification and limits

Tests use intercepted form pages, mocked Gmail and board responses, and separate PostgreSQL accounts. A real OAuth consent flow, deployed extension installation, and live employer access require separate validation. Automatic outreach, private recruiter search, calendar synchronization, autonomous submissions, billing and public rollout remain future milestones.
