// Marketing page, ported from docs/milestone-3/prototype/landing.html. Pricing reflects the plan
// decisions (Pakistan first, Pro PKR 6,000); payments arrive in milestone 11.
import { Brand, Icon } from '@/components/icons';
import { currentUser } from '@/lib/api';

export default async function Landing() {
  const user = await currentUser();
  const start = user ? '/app' : '/signup';
  return (
    <>
      <header className="site-nav">
        <Brand />
        <nav aria-label="Main"><a href="#how">How it works</a><a href="#privacy">Privacy</a><a href="#pricing">Pricing</a>{user ? <a href="/app">Your account</a> : <a href="/signin">Sign in</a>}</nav>
        <a className="btn btn-primary" href={start}>{user ? 'Open your account' : 'Start practising free'}</a>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1 className="display-xl">Walk into every interview already rehearsed.</h1>
            <p className="lead">Add the job you applied for and your resume, then keep a private cue card beside the real call with short answers built from your own experience.</p>
            <div className="hero-cta"><a className="btn btn-primary btn-lg" href={start}>Start practising free</a><a className="btn btn-quiet btn-lg" href="/download"><Icon name="download" />Download for Windows</a></div>
            <p className="hero-note">20 free minutes, no card needed. Pay in rupees with a card, JazzCash, Easypaisa or Raast.</p>
          </div>
          <div>
            <div className="call solo">
              <div className="tile"><div className="who"><span className="face">HR</span></div><span className="name">Hamza Rauf</span></div>
              <div className="call-bar"><i /><i /><i /><i className="leave" /></div>
              <aside className="overlay" aria-label="Example of the Interviewly assistant">
                <div className="ov-head"><span className="ov-state"><span className="pulse" />Answering</span><span className="privacy"><Icon name="eyeoff" />Hidden from screen share</span></div>
                <div className="ov-body">
                  <p className="ov-q"><span className="ov-kind">Behavioral</span><strong>Tell me about a time you handled a production incident under pressure.</strong></p>
                  <p className="ov-answer">During a sale, checkout failed for 18 minutes. <span className="cue">I led the rollback and the fix</span>, and we had no repeat incidents that quarter.</p>
                  <ul className="ov-points">
                    <li><b>S</b><span>Payment API timeouts blocked about 30% of orders at peak.</span></li>
                    <li><b>A</b><span>Rolled back, added a circuit breaker and a retry queue.</span></li>
                    <li><b>R</b><span>Recovered every order the same day and wrote the runbook.</span></li>
                  </ul>
                </div>
                <div className="ov-foot"><span><kbd>Ctrl</kbd> <kbd>Enter</kbd> Ask</span><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>S</kbd> Shorter</span><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>H</kbd> Hide</span></div>
              </aside>
            </div>
          </div>
        </section>

        <section className="section" id="how" style={{ paddingTop: 24 }}>
          <h2 className="display-l">From job post to confident answers</h2>
          <ol className="steps">
            <li><h3 className="h3">Add your resume and the job</h3><p>We pull out your experience, skills and the stories worth telling, and match them to what the role asks for.</p></li>
            <li><h3 className="h3">Check your setup</h3><p>The desktop app tests your audio and whether the assistant shows up in your screen share, before the interview starts.</p></li>
            <li><h3 className="h3">Keep your cue card open in the call</h3><p>The app hears the question and shows a short answer built from your own experience, as you start to reply.</p></li>
          </ol>
        </section>

        <section className="band" id="privacy"><div className="section">
          <div><h2 className="display-l">Your notes stay on your screen</h2><p className="lead" style={{ marginTop: 16 }}>On Windows 10 and 11, the assistant window is left out when you share your screen. On a Mac, some meeting apps can still capture it, and the app tells you when that is the case, so you are never guessing.</p></div>
          <dl>
            <div><dt><Icon name="eyeoff" />Checked on your computer</dt><dd>A one-click test shows whether the window appears in your screen share before the interview starts.</dd></div>
            <div><dt><Icon name="mic" />Audio is never stored</dt><dd>Speech is turned into text as it happens. Transcripts are encrypted and kept for 30 days unless you delete them sooner.</dd></div>
            <div><dt><Icon name="flag" />Follow the interview&apos;s rules</dt><dd>Some employers ban AI help during interviews. You are responsible for using live help only where it is allowed.</dd></div>
          </dl>
        </div></section>

        <section className="section" id="pricing">
          <h2 className="display-l">Priced in rupees, capped so it stays fair</h2>
          <p className="lead" style={{ marginTop: 12 }}>Cancel in one click, and get a full refund within 7 days if you used less than 30 minutes.</p>
          <div style={{ marginTop: 32 }}><div className="plans">
            <article className="plan"><h3 className="h3">Basic</h3><p className="muted small">For your first few interviews</p><p className="price"><span className="num">Rs 2,500</span> a month</p>
              <ul><li><Icon name="check" />5 live hours</li><li><Icon name="check" />Resume and job analysis</li></ul><a className="btn btn-quiet btn-block" href={start}>Choose Basic</a></article>
            <article className="plan plan-main"><p className="tag tag-indigo">Most chosen</p><h3 className="h3">Pro</h3><p className="muted small">For an active job search</p><p className="price"><span className="num">Rs 6,000</span> a month</p>
              <ul><li><Icon name="check" />15 live hours, unused hours roll over a month</li><li><Icon name="check" />Stronger model for technical questions</li><li><Icon name="check" />Full transcript after every session</li></ul><a className="btn btn-primary btn-block" href={start}>Choose Pro</a></article>
            <article className="plan"><h3 className="h3">Premium</h3><p className="muted small">For senior and technical roles</p><p className="price"><span className="num">Rs 20,000</span> a month</p>
              <ul><li><Icon name="check" />30 live hours</li><li><Icon name="check" />Strongest model on every answer</li><li><Icon name="check" />System design and coding help</li></ul><a className="btn btn-quiet btn-block" href={start}>Choose Premium</a></article>
          </div></div>
          <div className="pay"><span className="tag tag-plain">Visa</span><span className="tag tag-plain">Mastercard</span><span className="tag tag-plain">JazzCash</span><span className="tag tag-plain">Easypaisa</span><span className="tag tag-plain">Raast</span></div>
        </section>

        <section className="section" style={{ paddingTop: 24 }}>
          <h2 className="display-l">Questions people ask</h2>
          <div className="faq">
            <details open><summary>Can the interviewer see the assistant?</summary><p>On Windows 10 (version 2004 or later) and Windows 11, the window is left out of screen sharing when you share your whole screen. It still shows if you share the assistant window itself, on a Mac in some apps, or to anyone looking at your screen. The status badge in the app always tells you which applies.</p></details>
            <details><summary>Which meeting apps does it work with?</summary><p>Any app that plays the interviewer through your computer&apos;s speakers or headphones, including Zoom, Google Meet, Microsoft Teams and Webex, in the app or the browser.</p></details>
            <details><summary>Is it allowed in my interview?</summary><p>It depends on the employer. Many allow notes; some ban AI help. Check the rules you were given and follow them.</p></details>
            <details><summary>Do you store my interviews?</summary><p>No audio is stored. Transcripts and answers are encrypted and deleted after 30 days, or sooner if you choose. You can delete your whole account at any time.</p></details>
          </div>
        </section>
      </main>
      <footer><div className="section"><span>Interviewly (working name).</span><nav aria-label="Legal"><a href="/terms">Terms</a><a href="/privacy">Privacy</a></nav></div></footer>
    </>
  );
}
