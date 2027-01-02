import type { Metadata } from "next";
import { GA_ID } from "@/lib/config";
import Link from "next/link";
import { CookieChoiceReset } from "@/components/landing/CookieBanner";
import { LegalPage } from "@/components/landing/LegalPage";
import { LANDING, waLink } from "@/lib/landing";

export const metadata: Metadata = {
  title: "Privacy Policy | Hamza Teaches",
  description:
    "What Hamza Teaches collects on this website and in the student portal, why, who it is shared with, how long it is kept, and how to see, change or delete it.",
  alternates: { canonical: "/privacy" },
};

const UPDATED = "25 December 2026";

export default function PrivacyPage() {
  const wa = (
    <a href={waLink()} target="_blank" rel="noopener noreferrer">
      WhatsApp
    </a>
  );

  return (
    <LegalPage
      path="/privacy"
      eyebrow="Privacy"
      title="Privacy policy"
      updated={UPDATED}
      intro={
        <>
          <p>
            This policy explains what information I collect when you visit hamzateaches.com, book a free trial
            lesson, or study with me through the student portal; why I need it; who helps me look after it; and
            what you can ask me to do with it.
          </p>
          <p className="mt-4">
            The short version: I only keep what I need to teach you and to reply to you. I never sell your
            information. You can ask me to see, correct or delete it at any time.
          </p>
        </>
      }
      sections={[
        {
          h: "1. Who is responsible",
          body: (
            <p>
              Hamza Teaches is run by Hamza, an independent teacher based in Rawalpindi, Pakistan, teaching students
              online in Pakistan and abroad. I decide how your information is used, so I am responsible for it.
              Contact me on {wa}, on Instagram at{" "}
              <a href={LANDING.instagram} target="_blank" rel="noopener noreferrer">@hamzateaches</a>, or by
              email at <a href={`mailto:${LANDING.email}`}>{LANDING.email}</a>.
            </p>
          ),
        },
        {
          h: "2. What I collect and why",
          body: (
            <>
              <p>
                <strong className="text-foreground">When you visit the website.</strong> You can read every public
                page without giving me anything. The site uses the Meta (Facebook) pixel, which records the pages
                you open and the buttons you press (for example &quot;Book free trial&quot;) together with
                technical details such as your browser and device. I use this to see how many people visit and to
                show my Instagram and Facebook ads to the right students.
              </p>
              <p>
                <strong className="text-foreground">When you book a free trial or message me.</strong> The booking
                calendar and WhatsApp buttons open WhatsApp with a message already typed in: the subject, level,
                exam board, your preferred day and time, whether you are a student or a parent, and online or in
                person. Nothing is sent until you press send. I then have your WhatsApp name and number and
                whatever you choose to tell me. I use it to arrange the lesson and answer your questions.
              </p>
              <p>
                <strong className="text-foreground">When you use the grade predictor.</strong> Your marks are worked
                out on your own device. They are not stored or sent anywhere, unless you choose to send your result
                to me on WhatsApp.
              </p>
              <p>
                <strong className="text-foreground">When you practise.</strong> The subjects you open or pick, your
                scores and the questions you missed are kept on your own device, so the site can show them to you
                again. I don&apos;t receive them.
              </p>
              <p>
                <strong className="text-foreground">When you join the waitlist.</strong> The free tools pages let you
                ask to hear about new tools, guides and courses. You give your first name, WhatsApp number, level,
                subjects and what you want to hear about. It is stored privately, seen only by me, and used only to
                message you about those things. Ask me on WhatsApp and I will delete it.
              </p>
              <p>
                <strong className="text-foreground">When you fill in my form on Facebook or Instagram.</strong> Meta passes
                me your name, your number and your answers. I use them only to message you about the class and the course.
                Ask me on WhatsApp and I will delete them.
              </p>
              <p>
                <strong className="text-foreground">When you use the free calculators.</strong> Your figures are worked
                out on your own device and are not stored or sent anywhere, unless you choose to send them to me on
                WhatsApp.
              </p>
              <p>
                <strong className="text-foreground">When you study with me.</strong> I create a student portal
                account for each enrolled student. It holds:
              </p>
              <ul>
                <li>your name, username, class group, and a phone or WhatsApp number (yours and, if given, a parent&apos;s)</li>
                <li>your test answers, photos you upload of written work, your marks and my feedback</li>
                <li>attendance, assignments, notes I share, and the monthly progress reports I write</li>
              </ul>
              <p>
                I use this to teach you, mark your work, track your progress and keep your parents informed.
                Monthly reports can be shared with parents through a private link. Anyone who has the link can open that report, so please keep it in the family.
              </p>
              <p>
                <strong className="text-foreground">In live classes.</strong> Classes run on Google Meet and are recorded
                so students can watch them again. Recordings are shared only with the students in that class.
              </p>
              <p>
                <strong className="text-foreground">In the phone app.</strong> The Hamza Teaches app for iPhone and Android shows
                the same student portal and free tools as this website, with the same account. If you turn on notifications,
                the app saves a code for your phone so Apple or Google can deliver my class, test and result reminders. Sign
                out or switch notifications off and I delete that code. The app asks for your camera or photos only when you
                choose to send me a photo of your work. The app has no ads and no analytics, and it does not track you across
                other apps or websites.
              </p>
              <p>
                <strong className="text-foreground">Practising in the app.</strong> Anyone can practise past paper questions
                in the app without an account. Your practice answers, paper results, saved questions, exam plan, the subjects
                you pick and any papers you download are saved on your phone only. I don&apos;t receive them. Deleting the app
                deletes them.
              </p>
            </>
          ),
        },
        {
          h: "3. The reasons I am allowed to use it",
          body: (
            <ul>
              <li><strong className="text-foreground">To provide lessons you asked for</strong>: your portal account, classes, marking and reports.</li>
              <li><strong className="text-foreground">Legitimate interests</strong>: replying to your messages, keeping the site and portal secure, and improving my teaching.</li>
              <li><strong className="text-foreground">Consent</strong>: advertising cookies, where the law where you live asks for it. You can withdraw it at any time.</li>
              <li><strong className="text-foreground">Legal duties</strong>: keeping payment records where the law requires.</li>
            </ul>
          ),
        },
        {
          h: "4. Cookies and similar storage",
          body: (
            <>
              <p>The website uses only two kinds:</p>
              <ul>
                <li>
                  <strong className="text-foreground">Advertising</strong>: the Meta pixel sets cookies (such as
                  _fbp) to measure visits and ads. If you visit from the UK or the EU, it only loads after you agree
                  in the cookie banner. You can also block it in your browser settings or limit it in your Facebook
                  ad preferences.
                </li>
                <li>
                  <strong className="text-foreground">Essential</strong>: when a student logs in, the portal keeps
                  the login in the browser so it does not ask on every page. Without it the portal cannot work.
                </li>
              </ul>
              {GA_ID ? (
                <p>
                  <strong className="text-foreground">Analytics</strong>: Google Analytics sets cookies (such as _ga)
                  to count visits and see which pages people find useful. It follows the same cookie choice as the
                  Meta pixel. There are no other analytics or tracking tools on the site.
                </p>
              ) : (
                <p>There are no other analytics or tracking tools on the site.</p>
              )}
              <CookieChoiceReset />
            </>
          ),
        },
        {
          h: "5. Who helps me look after it",
          body: (
            <>
              <p>
                I use a few trusted services to run the site and the classes. They only use your information to
                provide their service to me:
              </p>
              <ul>
                <li><strong className="text-foreground">Vercel</strong>: hosts the website.</li>
                <li><strong className="text-foreground">Supabase</strong>: stores portal accounts, marks and reports.</li>
                <li><strong className="text-foreground">Cloudinary</strong>: stores uploaded photos of work and shared notes.</li>
                <li><strong className="text-foreground">Meta</strong>: WhatsApp messages, and the advertising pixel.</li>
                <li><strong className="text-foreground">Google Meet</strong>: live classes and their recordings.</li>
                {GA_ID && <li><strong className="text-foreground">Google Analytics</strong>: counting visits to the public website.</li>}
                <li><strong className="text-foreground">YouTube</strong>: plays videos on the site, in privacy-enhanced mode.</li>
                <li><strong className="text-foreground">Expo</strong>: passes the phone app&apos;s notifications to Apple and Google.</li>
                <li><strong className="text-foreground">Apple and Google</strong>: deliver notifications to your phone, and run the App Store and Google Play.</li>
              </ul>
              <p>I never sell your information, and I never share it with other teachers, schools or advertisers.</p>
            </>
          ),
        },
        {
          h: "6. Where it is stored",
          body: (
            <p>
              These services may store information on servers outside Pakistan, for example in the United States
              or Europe. Each of them protects it under its own security and privacy commitments.
            </p>
          ),
        },
        {
          h: "7. How long I keep it",
          body: (
            <ul>
              <li><strong className="text-foreground">Enquiries and trial bookings</strong>: up to 12 months after the last message, unless you join.</li>
              <li><strong className="text-foreground">Student records</strong>: while you study with me and for 12 months after your last class, so results and reports stay available. Then I delete them.</li>
              <li><strong className="text-foreground">Parent report links</strong>: keep working for as long as I keep the student&apos;s records.</li>
              <li><strong className="text-foreground">Advertising cookies</strong>: as set by Meta, usually up to 90 days.</li>
            </ul>
          ),
        },
        {
          h: "8. Keeping it safe",
          body: (
            <p>
              The site and portal only work over encrypted connections. In the portal, each student can see only
              their own work and results. Only I, and the assistant who helps me, can see more than that. Logins are personal; please keep
              yours private and tell me straight away if someone else may have it.
            </p>
          ),
        },
        {
          h: "9. Students under 18",
          body: (
            <p>
              Most of my students are under 18. A parent or guardian is welcome to speak to me before a student
              joins, and can ask about or change their child&apos;s information at any time. For students under 13,
              I need a parent or guardian to agree before I create a portal account.
            </p>
          ),
        },
        {
          h: "10. Your rights",
          body: (
            <>
              <p>You (or a parent, for a student under 18) can ask me to:</p>
              <ul>
                <li>show you the information I hold about you</li>
                <li>correct anything that is wrong</li>
                <li>delete your information</li>
                <li>stop using it for something you object to, including advertising</li>
              </ul>
              <p>
                Message me on {wa} and I will reply within 30 days, usually much sooner. If you are not happy with
                my answer, you can contact the data protection authority where you live.
              </p>
            </>
          ),
        },
        {
          h: "11. Deleting your account",
          id: "delete",
          body: (
            <>
              <p>
                Your student account is the same on this website and in the Hamza Teaches app for iPhone and Android. To
                delete it, message me on {wa} or email <a href={`mailto:${LANDING.email}`}>{LANDING.email}</a> with your
                username. In the app you can also tap Me, then Request account deletion, which opens WhatsApp with the
                message ready to send. A parent can ask for a student under 18.
              </p>
              <ul>
                <li>
                  <strong className="text-foreground">What I delete</strong>: your portal account, test answers, photos
                  of your work, marks, feedback, reports, and the notification code for your phone.
                </li>
                <li>
                  <strong className="text-foreground">What I keep</strong>: payment records, only where the law requires
                  them (see section 3).
                </li>
                <li>
                  <strong className="text-foreground">On your phone</strong>: practice in the app is stored on your phone
                  only, so deleting the app removes it.
                </li>
              </ul>
              <p>I delete your account within 30 days and tell you when it is done, usually much sooner.</p>
            </>
          ),
        },
        {
          h: "12. Changes",
          body: (
            <p>
              If this policy changes, the new version goes on this page with a new date at the top. See also the{" "}
              <Link href="/terms">terms of use</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
