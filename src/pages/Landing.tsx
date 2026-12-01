import { Link } from 'react-router';
import type { ReactNode } from 'react';
import { HiOutlineArrowRight, HiOutlineChatBubbleLeftRight, HiOutlineCheck, HiOutlineClipboardDocumentList, HiOutlineDevicePhoneMobile, HiOutlineEye, HiOutlineLanguage, HiOutlineLockClosed, HiOutlineMicrophone, HiOutlineShieldCheck, HiOutlineSignalSlash, HiOutlineUserGroup, HiOutlineVideoCamera, HiOutlineBuildingOffice2, HiOutlineDocumentCheck, HiOutlineChartBar, HiOutlineArrowDownTray } from 'react-icons/hi2';
import { SiteLayout } from '../components/site/SiteLayout';
import { cx } from '../ui';

/* ------------------------------------------------------------------ building blocks */

function Section({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cx('scroll-mt-20', className)}>
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">{children}</div>
    </section>
  );
}

function Eyebrow({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <p className={cx('text-sm font-medium tracking-wide', dark ? 'text-neutral-400' : 'text-muted')}>{children}</p>;
}

function Heading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-[2.75rem] md:leading-[1.1]', className)}>{children}</h2>;
}

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-line bg-white p-6 transition-shadow hover:shadow-sm">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface text-xl" aria-hidden>{icon}</div>
      <h3 className="mt-5 text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{children}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ hero visual: a consultation, as it looks in the app */

function Bubble({ from, children, note }: { from: 'patient' | 'ai' | 'doctor'; children: ReactNode; note?: string }) {
  const mine = from === 'patient';
  return (
    <div className={cx('flex flex-col', mine ? 'items-end' : 'items-start')}>
      {!mine && <span className="mb-1 text-[11px] text-muted">{from === 'ai' ? 'SmartDoc assistant' : 'Dr Adaeze Okafor'}</span>}
      <div className={cx('max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed', mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-surface text-ink')}>{children}</div>
      {note && <span className="mt-1 text-[10px] text-muted">{note}</span>}
    </div>
  );
}

function ConsultationPreview() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-orange-50 via-white to-green-50" aria-hidden />
      <figure className="overflow-hidden rounded-[2rem] border border-line bg-white shadow-xl shadow-black/5" aria-label="Example of a SmartDoc consultation">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="text-sm font-semibold">Chest discomfort</p>
            <div className="mt-1 flex gap-1.5">
              <span className="rounded-full border border-orange-400 px-2 py-0.5 text-[11px] text-orange-600">Very urgent</span>
              <span className="rounded-full border border-green-500 px-2 py-0.5 text-[11px] text-green-700">With doctor</span>
            </div>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs"><HiOutlineLanguage aria-hidden /> Pidgin</span>
        </div>
        <div className="flex flex-col gap-3 px-5 py-5">
          <Bubble from="patient" note="Voice note · 0:14">“My chest dey pain me since morning, e dey go my left hand.”</Bubble>
          <Bubble from="ai">Sorry about the pain. E start suddenly? You dey sweat or your breath dey short?</Bubble>
          <Bubble from="patient">Small sweat, breath dey short small.</Bubble>
          <div className="mx-auto rounded-xl bg-orange-50 px-3 py-2 text-center text-[12px] text-orange-800">
            Very urgent · a doctor has been alerted
          </div>
          <Bubble from="doctor">I’ve read your history. Please sit down and rest. I’m calling you now.</Bubble>
        </div>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3">
          <div className="flex-1 rounded-full bg-surface px-4 py-2.5 text-[13px] text-muted">Describe how you feel…</div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white" aria-hidden><HiOutlineMicrophone /></span>
        </div>
      </figure>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

const LANGUAGES = ['English', 'Pidgin', 'Yorùbá', 'Hausa', 'Igbo'];

const STEPS = [
  { n: '01', title: 'Tell us how you feel', body: 'Type or speak in English, Pidgin, Yorùbá, Hausa or Igbo. The assistant asks the questions a doctor would, one at a time, and knows your medical history.' },
  { n: '02', title: 'Know how urgent it is', body: 'Every answer is checked against emergency warning signs and graded using the South African Triage Scale. If it’s an emergency, you’re told straight away what to do.' },
  { n: '03', title: 'Reach a real doctor', body: 'When you need one, a verified doctor joins with a summary of everything you’ve said. Continue by chat, voice note, voice call or video, and get a prescription.' },
];

const TRIAGE = [
  { level: 'Emergency', tone: 'border-red-500 text-red-600', dot: 'bg-red-500', target: '2 min', body: 'Emergency instructions immediately, doctors on duty alerted by push and SMS. Never behind a payment.' },
  { level: 'Very urgent', tone: 'border-orange-400 text-orange-600', dot: 'bg-orange-400', target: '10 min', body: 'Routed to a doctor straight away, and escalated to more doctors if no one has accepted in time.' },
  { level: 'Urgent', tone: 'border-yellow-500 text-yellow-700', dot: 'bg-yellow-400', target: '1 hour', body: 'A doctor reviews your case and history within the hour.' },
  { level: 'Routine', tone: 'border-green-500 text-green-700', dot: 'bg-green-500', target: '4 hours', body: 'Self-care guidance now, and a doctor whenever you ask for one.' },
];

const FAQ = [
  { q: 'Is the assistant a doctor?', a: 'No. The assistant takes your history, checks for warning signs and gives general guidance. It never diagnoses or prescribes. Diagnoses and prescriptions only come from verified doctors.' },
  { q: 'What happens in an emergency?', a: 'If anything you say suggests an emergency, SmartDoc tells you immediately to call 112 or go to the nearest emergency department, and alerts doctors on duty. Emergencies never wait for payment. Please don’t wait for an online reply if you are seriously unwell.' },
  { q: 'Can I use it if I can’t type?', a: 'Yes. Record a voice note in your language and the assistant listens and answers. You can also have every reply read aloud.' },
  { q: 'How much does it cost?', a: 'Talking to the assistant is free. A consultation with a doctor has a fee, which you see before you pay. Each hospital sets its own; emergencies are never charged upfront.' },
  { q: 'Who can see my health records?', a: 'You, the doctors caring for you, and hospitals you choose to share with. You can withdraw a hospital’s access at any time, and you can see every time someone opened your records.' },
  { q: 'How do you know a hospital is real?', a: 'Hospitals register as a facility listed in Nigeria’s national Health Facility Registry, and the SmartDoc team verifies them before they can add doctors. The facility’s official contact is told about every registration.' },
];

export default function Landing() {
  return (
    <SiteLayout>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-12 pb-20 sm:px-8 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-neutral-600">
              <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden /> Available 24/7, in five Nigerian languages
            </p>
            <h1 className="mt-6 text-[2.6rem] leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl lg:text-[4.25rem]">
              Care that listens first, then gets you to a doctor.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-neutral-600">
              Describe how you feel, by text or voice, in your own language. SmartDoc works out how urgent it is and connects you with a verified doctor who already knows your story.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/register/patient" className="group inline-flex items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 font-medium text-white hover:bg-neutral-800">
                Start as a patient <HiOutlineArrowRight className="transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
              <Link to="/register/hospital" className="inline-flex items-center justify-center rounded-full border border-line px-7 py-4 font-medium hover:bg-surface">
                Register your hospital
              </Link>
            </div>
            <p className="mt-5 text-sm text-muted">
              Already have an account? <Link to="/login" className="font-medium text-ink underline underline-offset-4">Sign in</Link>
            </p>
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-neutral-600">
              <li className="flex items-center gap-2"><HiOutlineLockClosed aria-hidden /> Encrypted health records</li>
              <li className="flex items-center gap-2"><HiOutlineShieldCheck aria-hidden /> Verified doctors and hospitals</li>
              <li className="flex items-center gap-2"><HiOutlineDocumentCheck aria-hidden /> Built for the NDPA 2023</li>
            </ul>
          </div>
          <ConsultationPreview />
        </div>
        <div className="border-y border-line bg-surface">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-5 py-6 text-[15px] sm:px-8">
            <span className="text-sm text-muted">Speak to SmartDoc in</span>
            {LANGUAGES.map((l) => <span key={l} className="font-medium">{l}</span>)}
          </div>
        </div>
      </section>

      {/* How it works */}
      <Section id="how-it-works">
        <Eyebrow>How it works</Eyebrow>
        <Heading>From “I don’t feel well” to the right care, in minutes.</Heading>
        <ol className="mt-14 grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="relative rounded-3xl bg-surface p-7">
              <span className="text-sm font-medium text-muted">{s.n}</span>
              <h3 className="mt-8 text-xl font-semibold">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Patients */}
      <Section id="patients" className="bg-surface">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Eyebrow>For patients</Eyebrow>
            <Heading>Health care that fits how you actually live.</Heading>
          </div>
          <Link to="/register/patient" className="inline-flex items-center gap-2 font-medium underline-offset-4 hover:underline">
            Create a free account <HiOutlineArrowRight aria-hidden />
          </Link>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Feature icon={<HiOutlineMicrophone />} title="Talk, don’t type">Send a voice note and the assistant listens and answers. Have replies read aloud if reading is hard.</Feature>
          <Feature icon={<HiOutlineLanguage />} title="Your language">The assistant speaks English, Pidgin, Yorùbá, Hausa and Igbo, and follows the language you use.</Feature>
          <Feature icon={<HiOutlineVideoCamera />} title="Chat, call or video">Continue with your doctor by message, voice note, photo, voice call or video call.</Feature>
          <Feature icon={<HiOutlineClipboardDocumentList />} title="Prescriptions and follow-ups">Get e-prescriptions you can download, and book follow-up appointments with the same doctor.</Feature>
          <Feature icon={<HiOutlineEye />} title="You control your records">Choose which hospitals can see your history, withdraw access any time, and see who opened your records.</Feature>
          <Feature icon={<HiOutlineSignalSlash />} title="Works on weak networks">The mobile app keeps your history on your phone and sends your messages when the network returns.</Feature>
        </div>
      </Section>

      {/* Safety */}
      <Section id="safety">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.15fr]">
          <div>
            <Eyebrow>Safety first</Eyebrow>
            <Heading>Every conversation is triaged. Emergencies never wait.</Heading>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-neutral-600">
              Two independent checks run on everything you tell us: fixed rules that catch danger signs like chest pain, stroke symptoms, heavy bleeding or thoughts of self-harm in all five languages, and a clinical assessment by the assistant. The more serious result always wins.
            </p>
            <p className="mt-6 max-w-lg text-sm text-muted">Target times for a doctor to accept your case. If one is missed, the case automatically goes to more doctors and the hospital is alerted.</p>
          </div>
          <ul className="grid gap-3">
            {TRIAGE.map((t) => (
              <li key={t.level} className="flex gap-5 rounded-3xl border border-line p-5 sm:items-center">
                <div className="w-24 shrink-0">
                  <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', t.tone)}>
                    <span className={cx('h-1.5 w-1.5 rounded-full', t.dot)} aria-hidden />{t.level}
                  </span>
                  <p className="mt-2 text-2xl font-semibold tracking-tight">{t.target}</p>
                </div>
                <p className="text-[15px] leading-relaxed text-muted">{t.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Hospitals */}
      <Section id="hospitals" className="bg-surface">
        <div className="grid items-start gap-14 lg:grid-cols-2">
          <div>
            <Eyebrow>For hospitals</Eyebrow>
            <Heading>Bring your hospital online, without the paperwork.</Heading>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-neutral-600">
              Patients arrive already triaged, with a clinical summary your doctors can approve in seconds. You see every case, every doctor and every record access in one place.
            </p>
            <ul className="mt-8 space-y-3 text-[15px]">
              {['Register as your facility in the national Health Facility Registry', 'Verified by SmartDoc before you can add doctors', 'Invite doctors by email or spreadsheet; they can serve several hospitals', 'Set your own consultation fee, paid securely through Paystack'].map((x) => (
                <li key={x} className="flex gap-3"><HiOutlineCheck className="mt-1 shrink-0 text-green-600" aria-hidden />{x}</li>
              ))}
            </ul>
            <Link to="/register/hospital" className="mt-10 inline-flex items-center gap-2 rounded-full bg-ink px-7 py-4 font-medium text-white hover:bg-neutral-800">
              Register your hospital <HiOutlineArrowRight aria-hidden />
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Feature icon={<HiOutlineChartBar />} title="Live case board">Active consultations by urgency, with alerts when a case is close to its target time.</Feature>
            <Feature icon={<HiOutlineUserGroup />} title="Your doctor roster">Who is on duty, who is handling what, and doctors’ access ends the moment they leave.</Feature>
            <Feature icon={<HiOutlineBuildingOffice2 />} title="Patients who chose you">Patients consent to share their records with your hospital, and can see that you did.</Feature>
            <Feature icon={<HiOutlineDocumentCheck />} title="A tamper-evident audit trail">Every read of a patient’s record is logged, searchable and exportable for compliance.</Feature>
          </div>
        </div>
      </Section>

      {/* Privacy band */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <Eyebrow dark>Privacy and security</Eyebrow>
          <Heading className="text-white">Your health data stays yours.</Heading>
          <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: <HiOutlineLockClosed />, title: 'Encrypted', body: 'Messages, voice notes, photos and records are encrypted at rest and in transit.' },
              { icon: <HiOutlineEye />, title: 'Consent-based access', body: 'Hospitals see your records only when you allow it, and only while you allow it.' },
              { icon: <HiOutlineShieldCheck />, title: 'Every access logged', body: 'An append-only audit trail records who opened what, and when. You can see yours.' },
              { icon: <HiOutlineArrowDownTray />, title: 'Export or delete', body: 'Download a copy of your data or delete your account from your profile, any time.' },
            ].map((x) => (
              <div key={x.title}>
                <div className="text-2xl text-neutral-400" aria-hidden>{x.icon}</div>
                <h3 className="mt-4 text-lg font-semibold">{x.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-neutral-400">{x.body}</p>
              </div>
            ))}
          </div>
          <Link to="/privacy" className="mt-12 inline-flex items-center gap-2 font-medium text-white underline-offset-4 hover:underline">
            Read our privacy notice <HiOutlineArrowRight aria-hidden />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <Section id="faq">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <Eyebrow>Questions</Eyebrow>
            <Heading>Good to know.</Heading>
            <p className="mt-6 text-neutral-600">
              Can’t find your answer? Visit the <Link to="/help" className="font-medium text-ink underline underline-offset-4">help centre</Link> or <Link to="/contact" className="font-medium text-ink underline underline-offset-4">contact us</Link>.
            </p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-medium">
                  {f.q}
                  <span className="text-2xl leading-none text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-3 max-w-2xl leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      {/* Closing call to action */}
      <section className="px-5 pb-20 sm:px-8 md:pb-28">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 rounded-[2rem] bg-surface p-8 sm:p-12 md:flex-row md:items-center md:justify-between md:p-16">
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-4xl">Not feeling well? Start a conversation now.</h2>
            <p className="mt-4 text-neutral-600">It’s free to talk to the assistant. Use SmartDoc in your browser or in the mobile app.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto">
            <Link to="/register/patient" className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 font-medium text-white hover:bg-neutral-800">
              <HiOutlineChatBubbleLeftRight aria-hidden /> Start now
            </Link>
            <span className="inline-flex items-center justify-center gap-2 text-sm text-muted"><HiOutlineDevicePhoneMobile aria-hidden /> iPhone and Android apps</span>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
