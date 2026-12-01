import { Link } from 'react-router';
import type { ReactNode } from 'react';
import { ArticlePage } from '../../components/site/SiteLayout';

/** In-page contents for long documents (desktop sidebar). */
function Contents({ items }: { items: [id: string, label: string][] }) {
  return (
    <nav aria-label="On this page">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">On this page</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {items.map(([id, label]) => (
          <li key={id}><a href={`#${id}`} className="text-muted hover:text-ink">{label}</a></li>
        ))}
      </ul>
    </nav>
  );
}

function H2({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="scroll-mt-24">{children}</h2>;
}

/* ------------------------------------------------------------------ About */

export function AboutPage() {
  return (
    <ArticlePage
      eyebrow="About SmartDoc"
      title="Good health care should start with being heard."
      intro={<p>Too many people in Nigeria wait hours to be seen, travel far for advice they could have had at home, or put off care until it becomes an emergency. SmartDoc exists to close that gap.</p>}
    >
      <h2>What we do</h2>
      <p>
        SmartDoc gives everyone a health assistant that listens, any time of day, in the language they think in: English, Pidgin, Yorùbá, Hausa or Igbo. It takes a careful history, checks for danger signs, and tells you how urgent things are. When you need a doctor, it brings one in: a verified doctor from a registered hospital, who starts with your whole story instead of asking you to repeat it.
      </p>
      <p>For hospitals, SmartDoc is a way to reach patients beyond their walls, with cases that arrive already triaged and summarised, and the oversight that clinical work demands.</p>

      <h2>What we believe</h2>
      <h3>Safety comes before convenience</h3>
      <p>The assistant never diagnoses or prescribes. Emergency warning signs are checked by fixed rules as well as by the assistant, the more serious result always wins, and emergencies are never held behind a payment.</p>
      <h3>Language should never be a barrier</h3>
      <p>People describe symptoms best in their own words. SmartDoc follows the language you use, lets you speak instead of type, and can read its replies aloud.</p>
      <h3>Trust is earned and checked</h3>
      <p>Hospitals register as a facility in Nigeria’s national Health Facility Registry and are verified before they can add doctors. Doctors are verified too. Every access to a patient’s record is logged in a tamper-evident audit trail.</p>
      <h3>Your data is yours</h3>
      <p>You decide which hospitals can see your records, you can see who opened them, and you can download or delete your data at any time. See our <Link to="/privacy">privacy notice</Link>.</p>

      <h2>Talk to us</h2>
      <p>Hospitals interested in joining, partners and journalists can reach the team through our <Link to="/contact">contact page</Link>. If you need help with your account, the <Link to="/help">help centre</Link> has answers to the most common questions.</p>
    </ArticlePage>
  );
}

/* ------------------------------------------------------------------ Privacy */

const PRIVACY_SECTIONS: [string, string][] = [
  ['who-we-are', 'Who we are'],
  ['what-we-collect', 'What we collect'],
  ['why', 'Why we use it'],
  ['ai', 'The AI assistant'],
  ['sharing', 'Who we share it with'],
  ['transfers', 'Transfers outside Nigeria'],
  ['security', 'How we protect it'],
  ['retention', 'How long we keep it'],
  ['rights', 'Your rights'],
  ['children', 'Children'],
  ['changes', 'Changes'],
  ['contact', 'Contact us'],
];

export function PrivacyPage() {
  return (
    <ArticlePage
      eyebrow="Legal"
      title="Privacy notice"
      updated="1 December 2026"
      intro={<p>This notice explains what personal and health information SmartDoc collects, why, who can see it, and the choices you have. We process your data under the Nigeria Data Protection Act 2023 (NDPA).</p>}
      aside={<Contents items={PRIVACY_SECTIONS} />}
    >
      <H2 id="who-we-are">Who we are</H2>
      <p>SmartDoc operates the SmartDoc website and mobile apps and is the data controller for the information described here. Hospitals that use SmartDoc are separate controllers for the records they create when caring for you.</p>

      <H2 id="what-we-collect">What we collect</H2>
      <ul>
        <li><strong>Account details:</strong> your name, email, phone number, password (stored only as a secure hash) and preferred language.</li>
        <li><strong>Health information:</strong> what you tell the assistant and your doctors, including messages, voice notes and their transcripts, photos and videos; your medical profile (allergies, medicines, conditions, blood group, genotype); triage results, clinical summaries and prescriptions.</li>
        <li><strong>Consultation records:</strong> appointments, call times and lengths, call recordings (only when both you and your doctor agree during the call; either of you can stop it), and payments (we never see your full card details; Paystack processes them).</li>
        <li><strong>Technical information:</strong> device type, app version, IP address and security logs, used to keep your account safe.</li>
        <li><strong>Hospital and doctor information:</strong> facility registration details, professional licence numbers and verification documents.</li>
      </ul>

      <H2 id="why">Why we use it</H2>
      <p>We use your information to give you care: to triage your symptoms, connect you with a doctor, run consultations, issue prescriptions and keep your records. We process health information on the basis of your explicit consent, which you give when you create your account and which you can withdraw. In an emergency we may also act to protect your vital interests, for example by alerting doctors on duty. We use account and technical information to run, secure and improve the service, and to meet our legal obligations.</p>
      <p>We do not sell your data, and we do not use your health information for advertising.</p>

      <H2 id="ai">The AI assistant</H2>
      <p>The assistant is an AI system. It takes your history and gives general guidance; it does not diagnose or prescribe, and a doctor reviews its summary before relying on it. To answer you, your conversation and relevant parts of your medical profile are sent to our AI provider, which processes them on our behalf and does not use them to train its models. If you use voice, your recordings are sent to our speech provider to be transcribed, and replies you ask to hear are turned into speech.</p>

      <H2 id="sharing">Who we share it with</H2>
      <ul>
        <li><strong>Call recordings</strong> are kept in your consultation like your other records, so they can be played by you and the people caring for you.</li>
        <li><strong>Doctors caring for you,</strong> during your consultation and for a limited time afterwards so they can follow up.</li>
        <li><strong>Hospitals you choose.</strong> A hospital sees your records only if you consent, and you can withdraw that consent at any time in your profile.</li>
        <li><strong>Service providers</strong> who process data for us under contract: AI (Anthropic), speech (Spitch), voice and video calls (LiveKit), payments (Paystack), email and SMS delivery, push notifications, error monitoring (with health data removed), and secure hosting and storage.</li>
        <li><strong>Authorities,</strong> when the law requires it.</li>
      </ul>

      <H2 id="transfers">Transfers outside Nigeria</H2>
      <p>Some of our providers process data outside Nigeria. When they do, we rely on the transfer safeguards the NDPA allows, such as contractual protections, and we share only what each provider needs.</p>

      <H2 id="security">How we protect it</H2>
      <ul>
        <li>Messages, transcripts, notes, files and identity numbers are encrypted at rest, and all traffic is encrypted in transit.</li>
        <li>Files are only reachable through short-lived signed links, after an access check.</li>
        <li>Every read of a patient record is written to an append-only, tamper-evident audit log. You can see who accessed your records.</li>
        <li>Two-step verification is available to everyone and can be required for staff. Admin tools are separately protected.</li>
        <li>Error reports sent to our monitoring service have message content, request bodies and identifying details removed.</li>
      </ul>

      <H2 id="retention">How long we keep it</H2>
      <p>We keep your records while your account is open. If you delete your account, we delete or anonymise your personal data, except clinical records that doctors and hospitals must keep for the period the law requires, and audit logs needed to show who accessed records.</p>

      <H2 id="rights">Your rights</H2>
      <p>Under the NDPA you have the right to:</p>
      <ul>
        <li>access your data and get a copy (download it from your profile);</li>
        <li>correct inaccurate data;</li>
        <li>have your data deleted (delete your account from your profile);</li>
        <li>withdraw consent, including a hospital’s access to your records, at any time;</li>
        <li>object to or restrict certain processing, and data portability;</li>
        <li>complain to the Nigeria Data Protection Commission.</li>
      </ul>
      <p>To use any of these rights, use the options in your profile or <Link to="/contact">contact us</Link>.</p>

      <H2 id="children">Children</H2>
      <p>SmartDoc accounts are for adults. A parent or guardian may use their own account to seek care for a child in their care.</p>

      <H2 id="changes">Changes</H2>
      <p>If we change this notice in a way that matters, we’ll tell you in the app or by email before the change takes effect.</p>

      <H2 id="contact">Contact us</H2>
      <p>For privacy questions or requests, contact our data protection officer through the <Link to="/contact">contact page</Link> and choose “Privacy and my data”.</p>
    </ArticlePage>
  );
}

/* ------------------------------------------------------------------ Terms */

const TERMS_SECTIONS: [string, string][] = [
  ['service', 'The service'],
  ['emergencies', 'Emergencies'],
  ['assistant', 'The assistant is not a doctor'],
  ['accounts', 'Your account'],
  ['payments', 'Payments'],
  ['hospitals', 'Hospitals and doctors'],
  ['use', 'Acceptable use'],
  ['liability', 'Liability'],
  ['law', 'Governing law'],
];

export function TermsPage() {
  return (
    <ArticlePage
      eyebrow="Legal"
      title="Terms of use"
      updated="1 December 2026"
      intro={<p>These terms apply when you use SmartDoc. Please read them with our <Link to="/privacy" className="underline">privacy notice</Link>.</p>}
      aside={<Contents items={TERMS_SECTIONS} />}
    >
      <H2 id="service">The service</H2>
      <p>SmartDoc connects patients with an AI health assistant and with verified doctors at registered hospitals, by chat, voice note, voice call and video. Doctors and hospitals are responsible for the medical care they give.</p>

      <H2 id="emergencies">Emergencies</H2>
      <p><strong>SmartDoc is not an emergency service.</strong> If you or someone else may be seriously ill or injured, call 112 or go to the nearest hospital emergency department immediately. Don’t wait for a reply on SmartDoc.</p>

      <H2 id="assistant">The assistant is not a doctor</H2>
      <p>The assistant gives general guidance based on what you tell it. It does not diagnose, prescribe, or replace an examination by a doctor. Tell it the truth and as much as you can; its guidance can only be as good as the information it has.</p>

      <H2 id="accounts">Your account</H2>
      <p>You must be 18 or older to create an account, and give accurate details. Keep your password and recovery codes safe; you are responsible for activity on your account. You can delete your account at any time from your profile.</p>

      <H2 id="payments">Payments</H2>
      <p>Talking to the assistant is free. A doctor consultation has a fee set by the hospital, shown before you pay, and processed by Paystack. Emergencies are never charged upfront. If a consultation doesn’t go ahead, you can ask for a refund through the help centre.</p>

      <H2 id="hospitals">Hospitals and doctors</H2>
      <p>Hospitals must register as a facility listed in the national Health Facility Registry and be verified by SmartDoc before adding doctors. Hospitals and doctors must hold the licences their work requires, keep patient information confidential, and access records only to care for patients.</p>

      <H2 id="use">Acceptable use</H2>
      <p>Don’t misuse SmartDoc: no false information, impersonation, harassment of doctors or staff, attempts to access other people’s data, or interference with the service. We may suspend accounts that break these terms.</p>

      <H2 id="liability">Liability</H2>
      <p>We work hard to keep SmartDoc available and accurate, but we can’t promise it will always be uninterrupted. To the extent the law allows, SmartDoc is not liable for losses caused by relying on the assistant’s general guidance instead of seeking medical care. Nothing in these terms limits rights you have under Nigerian consumer protection law.</p>

      <H2 id="law">Governing law</H2>
      <p>These terms are governed by the laws of the Federal Republic of Nigeria. Questions? <Link to="/contact">Contact us</Link>.</p>
    </ArticlePage>
  );
}
