"""Generates the round-2 static design mockups for Interviewly (milestone 3).

Run from anywhere: python3 docs/milestone-3/prototype/tools/build.py
It rewrites the HTML pages in the prototype folder; assets/styles.css is edited by hand.
"""
import os
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the prototype folder

SPRITE = '''<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="mark" viewBox="0 0 24 24"><g fill="#fff"><rect x="5.5" y="5.5" width="13" height="13"/><rect x="5.5" y="5.5" width="13" height="13" transform="rotate(45 12 12)"/></g><rect x="9.6" y="9.6" width="4.8" height="4.8" fill="#F3B62D"/></symbol>
<symbol id="eyeoff" viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c5 0 8.5 4.5 9.5 7a13 13 0 0 1-2.7 3.9M6.4 6.4C4.4 7.8 3 9.9 2.5 12c1 2.5 4.5 7 9.5 7a9.7 9.7 0 0 0 5.3-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></symbol>
<symbol id="home" viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/></symbol>
<symbol id="mic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></symbol>
<symbol id="speaker" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></symbol>
<symbol id="doc" viewBox="0 0 24 24"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></symbol>
<symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
<symbol id="card" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/></symbol>
<symbol id="gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></symbol>
<symbol id="play" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/></symbol>
<symbol id="check" viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></symbol>
<symbol id="lattice" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10"/><rect x="7" y="7" width="10" height="10" transform="rotate(45 12 12)"/></symbol>
<symbol id="alert" viewBox="0 0 24 24"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/></symbol>
<symbol id="upload" viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></symbol>
<symbol id="search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></symbol>
<symbol id="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></symbol>
<symbol id="users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></symbol>
<symbol id="chart" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></symbol>
<symbol id="route" viewBox="0 0 24 24"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/></symbol>
<symbol id="flag" viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></symbol>
<symbol id="download" viewBox="0 0 24 24"><path d="M12 4v12M7 11l5 5 5-5M4 20h16"/></symbol>
<symbol id="google" viewBox="0 0 24 24"><path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.1a4.4 4.4 0 0 1-1.9 2.9v2.4h3.1c1.8-1.7 2.7-4.1 2.7-7z" fill="#4285F4" stroke="none"/><path d="M12 21.5c2.6 0 4.7-.9 6.3-2.3l-3.1-2.4c-.9.6-2 .9-3.2.9-2.5 0-4.6-1.7-5.3-3.9H3.5v2.5A9.5 9.5 0 0 0 12 21.5z" fill="#34A853" stroke="none"/><path d="M6.7 13.8a5.7 5.7 0 0 1 0-3.6V7.7H3.5a9.5 9.5 0 0 0 0 8.6z" fill="#FBBC05" stroke="none"/><path d="M12 6.3c1.4 0 2.6.5 3.6 1.4l2.7-2.7A9.5 9.5 0 0 0 3.5 7.7l3.2 2.5C7.4 8 9.5 6.3 12 6.3z" fill="#EA4335" stroke="none"/></symbol>
</defs></svg>'''

def icon(name, cls='i'):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#{name}"/></svg>'

BRAND = f'<a class="brand" href="index.html"><span class="mark"><svg aria-hidden="true"><use href="#mark"/></svg></span>Interviewly</a>'

def page(fname, title, body, extra_css='', script=''):
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="stylesheet" href="assets/styles.css">
<style>{extra_css}</style>
</head>
<body>
{SPRITE}
{body}
{script}
</body>
</html>
'''
    with open(os.path.join(OUT, fname), 'w') as f:
        f.write(html)

USER_NAV = [('dashboard.html', 'home', 'Home'), ('mock.html', 'play', 'Practice'), ('history.html', 'clock', 'History'),
            ('resumes.html', 'doc', 'Resumes and jobs'), ('billing.html', 'card', 'Plan and billing'), ('settings.html', 'gear', 'Settings')]

def sidebar(active, items=USER_NAV, footer=True):
    links = ''.join(f'<a class="nav" href="{h}"{" aria-current=page" if h == active else ""}>{icon(ic)}<span class="label">{t}</span></a>' for h, ic, t in items)
    meter = '''<div class="meter-mini"><div class="row between small"><span class="muted">Live hours left</span><b>6 h 40 m</b></div><div class="bar" style="margin:8px 0 6px"><b style="width:44%"></b></div><span class="small muted">of 15 h on Pro, renews 28 Dec</span></div>''' if footer else ''
    return f'<aside class="side">{BRAND}{links}<div class="spacer"></div>{meter}</aside>'

def app(active, content, items=USER_NAV, footer=True):
    return f'<div class="app">{sidebar(active, items, footer)}<main class="main">{content}</main></div>'

# ---------------------------------------------------------------- overlay
def overlay(state='answer', privacy='hidden', time='18:42'):
    priv = (f'<span class="privacy">{icon("eyeoff","i i-sm")}Hidden from screen share</span>' if privacy == 'hidden'
            else f'<span class="privacy maybe">{icon("alert","i i-sm")}May be visible</span>')
    if state == 'answer':
        body = '''<div class="ov-body">
<p class="ov-q"><span class="ov-kind">Behavioral</span><strong>Tell me about a time you handled a production incident under pressure.</strong></p>
<p class="ov-answer">During a sale, checkout failed for 18 minutes. <span class="cue">I led the rollback and the fix</span>, and we had no repeat incidents that quarter.</p>
<ul class="ov-points">
<li><b>S</b><span>Payment API timeouts blocked about 30% of orders at peak.</span></li>
<li><b>A</b><span>Rolled back, added a circuit breaker and a retry queue.</span></li>
<li><b>R</b><span>Recovered every order the same day and wrote the runbook.<span class="caret"></span></span></li>
</ul></div>'''
        st = '<span class="ov-state"><span class="pulse"></span>Answering</span>'
    elif state == 'listen':
        body = '''<div class="ov-body"><p class="ov-q">Hamza is speaking</p><p style="margin-top:8px;color:#DADDEB;font-size:14.5px">So, walking through your resume, I see you moved a service from MongoDB to Postgres. What made you…</p></div>'''
        st = '<span class="ov-state"><span class="pulse"></span>Listening</span>'
    elif state == 'think':
        body = '''<div class="ov-body"><p class="ov-q"><span class="ov-kind">Technical</span><strong>Why Postgres, and how did you migrate without downtime?</strong></p><p class="ov-answer" style="color:var(--overlay-muted);font-weight:500">Drafting from your resume and the job description</p></div>'''
        st = '<span class="ov-state"><span class="pulse think"></span>Thinking</span>'
    else:  # mac warning
        body = '''<div class="ov-note">On this Mac, some meeting apps can capture this window when you share your screen. Run the screen-share test before your interview.</div><div class="ov-body" style="padding-top:0"><p class="ov-q">Waiting for the next question</p></div>'''
        st = '<span class="ov-state"><span class="pulse"></span>Listening</span>'
    foot = '<div class="ov-foot"><span><kbd>Ctrl</kbd> <kbd>Enter</kbd> Ask</span><span><kbd>Ctrl</kbd> <kbd>S</kbd> Shorter</span><span><kbd>Ctrl</kbd> <kbd>H</kbd> Hide</span><span class="left-hours">6 h 40 m left</span></div>' if state == 'answer' else ''
    return f'<aside class="overlay" aria-label="Interviewly assistant"><div class="ov-head">{st}{priv}<span class="ov-time">{time}</span></div>{body}{foot}</aside>'

def call(ov, solo=False):
    if solo:
        return f'''<div class="call solo"><div class="tile"><div class="who"><span class="face">HR</span></div><span class="name">Hamza Rauf</span></div><div class="call-bar"><i></i><i></i><i></i><i class="leave"></i></div>{ov}</div>'''
    return f'''<div class="call"><div class="tile"><div class="who"><span class="face">HR</span></div><span class="name">Hamza Rauf, Engineering Manager</span></div><div class="tile"><div class="who"><span class="face">SA</span></div><span class="name">You</span></div><div class="call-bar"><i></i><i></i><i></i><i class="leave"></i></div>{ov}</div>'''

PLANS = f'''<div class="plans">
<article class="plan"><h3 class="h3">Basic</h3><p class="muted small">For your first few interviews</p><p class="price"><span class="num">Rs 2,500</span> a month</p>
<ul><li>{icon("check","i i-sm")}5 live hours</li><li>{icon("check","i i-sm")}10 mock interviews with feedback</li><li>{icon("check","i i-sm")}Resume and job analysis</li></ul><a class="btn btn-quiet btn-block" href="auth.html">Choose Basic</a></article>
<article class="plan plan-main"><p class="tag tag-indigo">Most chosen</p><h3 class="h3">Pro</h3><p class="muted small">For an active job search</p><p class="price"><span class="num">Rs 6,000</span> a month</p>
<ul><li>{icon("check","i i-sm")}15 live hours, unused hours roll over a month</li><li>{icon("check","i i-sm")}40 mock interviews with feedback</li><li>{icon("check","i i-sm")}Stronger model for technical questions</li><li>{icon("check","i i-sm")}A report after every session</li></ul><a class="btn btn-primary btn-block" href="auth.html">Choose Pro</a></article>
<article class="plan"><h3 class="h3">Premium</h3><p class="muted small">For senior and technical roles</p><p class="price"><span class="num">Rs 20,000</span> a month</p>
<ul><li>{icon("check","i i-sm")}30 live hours</li><li>{icon("check","i i-sm")}100 mock interviews</li><li>{icon("check","i i-sm")}Strongest model on every answer</li><li>{icon("check","i i-sm")}System design and coding help</li></ul><a class="btn btn-quiet btn-block" href="auth.html">Choose Premium</a></article>
</div>'''

PLAN_CSS = '''
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border:1px solid var(--line);border-radius:var(--r-panel);background:var(--surface);overflow:hidden}
.plan{padding:28px 26px;display:flex;flex-direction:column;gap:12px;border-left:1px solid var(--line-soft)}
.plan:first-child{border-left:0}
.plan-main{background:linear-gradient(var(--indigo-wash),var(--indigo-wash)) top/100% 4px no-repeat,var(--surface)}
.plan .tag{align-self:flex-start}
.price{color:var(--ink-3);margin:6px 0 4px}.price .num{font-size:34px;color:var(--ink);margin-right:4px}
.plan ul{list-style:none;display:flex;flex-direction:column;gap:9px;margin-bottom:12px;flex:1}
.plan li{display:flex;gap:9px;font-size:14.5px}.plan li .i{color:var(--indigo);margin-top:3px}
@media(max-width:900px){.plans{grid-template-columns:1fr}.plan{border-left:0;border-top:1px solid var(--line-soft)}.plan:first-child{border-top:0}}
'''

# ================================================================ index (hub)
hub = f'''<main class="hub">
{BRAND}
<h1 class="display-l" style="margin-top:36px">Design mockups, round 2</h1>
<p class="lead" style="margin-top:12px">Milestone 3, 3 December 2026. The visual idea is the jaali: a carved lattice that lets the person inside see out while staying private, the way the assistant shows you notes that your screen share leaves out. "Interviewly" is a working name until the trademark check. All people, companies and figures are fictional.</p>
<ol>
<li><a href="landing.html">Website</a><span class="muted">Hero with a live answer, how it works, privacy, pricing in rupees, questions</span></li>
<li><a href="auth.html">Sign up and desktop sign-in</a><span class="muted">Account creation, and approving the desktop app from the browser</span></li>
<li><a href="signin.html">Sign in and password reset</a><span class="muted">Sign-in with an error, reset request, and the email-sent confirmation</span></li>
<li><a href="onboarding-goal.html">Onboarding</a><span class="muted">Four steps: goal, resume, target job, audio and screen-share check</span></li>
<li><a href="dashboard.html">Home</a><span class="muted">Next interview, prep checklist, hours and scores, recent sessions</span></li>
<li><a href="resumes.html">Resumes and jobs</a><span class="muted">Parsed profile, editable stories, saved job descriptions</span></li>
<li><a href="desktop.html">Desktop app and live assistant</a><span class="muted">Interview setup, the overlay on a call and its four states</span></li>
<li><a href="mock.html">Mock interview</a><span class="muted">AI interviewer, live transcript of your answer, what the role needs</span></li>
<li><a href="history.html">History</a><span class="muted">Search and filter past sessions</span></li>
<li><a href="report.html">Session report</a><span class="muted">Scores, feedback and a stronger answer for each question</span></li>
<li><a href="billing.html">Plan and billing</a><span class="muted">Usage, hour packs, ledger, invoices, cancellation</span></li>
<li><a href="settings.html">Settings</a><span class="muted">Answers, overlay, shortcuts, screen sharing, data</span></li>
<li><a href="states.html">Empty, loading and error states</a><span class="muted">First-use screens, progress, and what to do when something fails</span></li>
<li><a href="admin.html">Admin</a><span class="muted">Revenue, live sessions, AI cost per hour, users</span></li>
<li><a href="round-1.html">Round 1</a><span class="muted">Earlier direction, kept for comparison</span></li>
</ol></main>'''
page('index.html', 'Interviewly Mockups', hub)

# ================================================================ landing
landing_css = PLAN_CSS + '''
.site-nav{display:flex;align-items:center;gap:28px;max-width:1200px;margin:0 auto;padding:18px 24px}
.site-nav nav{display:flex;gap:24px;margin-left:auto}
.site-nav nav a{color:var(--ink-2);font-weight:700}
.hero{max-width:1200px;margin:0 auto;padding:48px 24px 72px;display:grid;grid-template-columns:minmax(0,0.95fr) minmax(0,1.05fr);gap:56px;align-items:center}
.hero .display-xl{max-width:11em}
.hero .lead{margin-top:20px}
.hero-cta{display:flex;gap:12px;margin-top:28px;flex-wrap:wrap}
.hero-note{margin-top:16px;color:var(--ink-3);font-size:14px}
.hero .call{min-height:540px}
.hero .call.solo{grid-template-columns:1fr}
.hero .call.solo .who{justify-items:start;padding-left:16%}
.hero .call .overlay{width:350px;top:22px;right:22px}
.section{max-width:1200px;margin:0 auto;padding:72px 24px}
.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px;margin-top:36px;counter-reset:s}
.steps li{list-style:none;border-top:2px solid var(--ink);padding-top:18px}
.steps li::before{counter-increment:s;content:counter(s);font-family:var(--display);font-weight:700;font-size:15px;color:var(--indigo);display:block;margin-bottom:10px}
.steps p{color:var(--ink-2);margin-top:6px}
.band{background:var(--ink) var(--jaali);color:#fff}
.band .section{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}
.band .lead{color:#C9CDE3}
.band dl{display:flex;flex-direction:column;gap:18px}
.band dt{font-weight:700;display:flex;gap:10px;align-items:center}
.band dd{color:#C9CDE3;margin:4px 0 0 28px}
.packs{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:16px;padding:18px 22px;border:1px dashed var(--line);border-radius:var(--r-panel);flex-wrap:wrap}
.pay{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}
.faq{max-width:760px;margin-top:28px;border-top:1px solid var(--line)}
.faq details{border-bottom:1px solid var(--line);padding:18px 0}
.faq summary{font-weight:700;font-size:16.5px;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:16px}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";font-family:var(--display);font-size:22px;line-height:1;color:var(--indigo)}
.faq details[open] summary::after{content:"\\2212"}
.faq p{color:var(--ink-2);margin-top:10px;max-width:40em}
footer{border-top:1px solid var(--line);background:var(--surface)}
footer .section{padding:32px 24px;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;color:var(--ink-3);font-size:14px}
footer nav{display:flex;gap:20px;flex-wrap:wrap}footer nav a{color:var(--ink-3)}
@media(max-width:900px){.hero .call.solo .who{justify-items:center;padding-left:0}.site-nav nav{display:none}.hero,.band .section{grid-template-columns:1fr;gap:36px}.steps{grid-template-columns:1fr;gap:28px}.hero .call .overlay{width:100%}.section{padding:56px 16px}.hero{padding:24px 16px 48px}}
'''
landing = f'''<header class="site-nav">{BRAND}<nav><a href="#how">How it works</a><a href="#privacy">Privacy</a><a href="#pricing">Pricing</a><a href="auth.html">Sign in</a></nav><a class="btn btn-primary" href="auth.html">Start practising free</a></header>
<main>
<section class="hero">
<div>
<h1 class="display-xl">Walk into every interview already rehearsed.</h1>
<p class="lead">Practise with questions drawn from the job you applied for, get honest feedback on every answer, and keep a private cue card beside the real call.</p>
<div class="hero-cta"><a class="btn btn-primary btn-lg" href="auth.html">Start practising free</a><a class="btn btn-quiet btn-lg" href="#">{icon("download")}Download for Windows</a></div>
<p class="hero-note">20 free minutes, no card needed. Pay in rupees with a card, JazzCash, Easypaisa or Raast.</p>
</div>
<div>{call(overlay(), solo=True)}</div>
</section>

<section class="section" id="how" style="padding-top:24px">
<h2 class="display-l">From job post to confident answers</h2>
<ol class="steps">
<li><h3 class="h3">Add your resume and the job</h3><p>We pull out your experience, skills and the stories worth telling, and match them to what the role asks for.</p></li>
<li><h3 class="h3">Rehearse with an AI interviewer</h3><p>Answer out loud. Get a score and a stronger version of each answer, then try again until it feels natural.</p></li>
<li><h3 class="h3">Keep your cue card open in the call</h3><p>The desktop app hears the question and shows a short answer built from your own experience, in under two seconds.</p></li>
</ol>
</section>

<section class="band" id="privacy"><div class="section">
<div><h2 class="display-l">Your notes stay on your screen</h2><p class="lead" style="margin-top:16px">On Windows 10 and 11, the assistant window is left out when you share your screen. On a Mac, some meeting apps can still capture it, and the app tells you when that is the case, so you are never guessing.</p></div>
<dl>
<div><dt>{icon("eyeoff")}Checked on your computer</dt><dd>A one-click test shows whether the window appears in your screen share before the interview starts.</dd></div>
<div><dt>{icon("mic")}Audio is never stored</dt><dd>Speech is turned into text as it happens. Transcripts are kept for 30 days unless you delete them sooner.</dd></div>
<div><dt>{icon("flag")}Follow the interview's rules</dt><dd>Some employers ban AI help during interviews. You are responsible for using live help only where it is allowed.</dd></div>
</dl></div></section>

<section class="section" id="pricing">
<h2 class="display-l">Priced in rupees, capped so it stays fair</h2>
<p class="lead" style="margin-top:12px">Every plan includes mock interviews. Cancel in one click, and get a full refund within 7 days if you used less than 30 minutes.</p>
<div style="margin-top:32px">{PLANS}</div>
<div class="packs"><div><b>Only one interview coming up?</b> <span class="muted">Buy hours without a subscription: Rs 2,000 for 3 hours or Rs 5,500 for 10 hours.</span></div><a class="btn btn-quiet" href="auth.html">Buy hours</a></div>
<div class="pay"><span class="tag tag-plain">Visa</span><span class="tag tag-plain">Mastercard</span><span class="tag tag-plain">JazzCash</span><span class="tag tag-plain">Easypaisa</span><span class="tag tag-plain">Raast</span></div>
</section>

<section class="section" style="padding-top:24px">
<h2 class="display-l">Questions people ask</h2>
<div class="faq">
<details open><summary>Can the interviewer see the assistant?</summary><p>On Windows 10 (version 2004 or later) and Windows 11, the window is left out of screen sharing in Zoom, Teams and Meet when you share your whole screen. It still shows if you share the assistant window itself, on a Mac in some apps, or to anyone looking at your screen. The status badge in the app always tells you which applies.</p></details>
<details><summary>Which meeting apps does it work with?</summary><p>Any app that plays the interviewer through your computer's speakers or headphones, including Zoom, Google Meet, Microsoft Teams and Webex, in the app or the browser.</p></details>
<details><summary>Is it allowed in my interview?</summary><p>It depends on the employer. Many allow notes; some ban AI help. Check the rules you were given and follow them. Practice and mock interviews are always fine.</p></details>
<details><summary>Do you store my interviews?</summary><p>No audio is stored. Transcripts and answers are encrypted and deleted after 30 days, or sooner if you choose. You can delete any session or your whole account at any time.</p></details>
<details><summary>What happens when my hours run out mid-interview?</summary><p>You get a warning at 10 and 2 minutes, and the session can finish on up to 10 grace minutes. It never cuts off in the middle of an answer.</p></details>
</div></section>
</main>
<footer><div class="section"><span>Interviewly (working name). A product of [Company] (Private) Limited, Pakistan.</span><nav><a href="#">Terms</a><a href="#">Privacy</a><a href="#">Refunds</a><a href="#">Acceptable use</a><a href="#">Contact</a></nav></div></footer>'''
landing_js = '''<script>
(function(){
  var el=document.querySelector('.hero .ov-answer'); if(!el) return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var pts=document.querySelectorAll('.hero .ov-points li'); pts.forEach(function(p){p.style.opacity=0});
  var html=el.innerHTML, text=el.textContent, i=0; el.textContent='';
  var t=setInterval(function(){ i+=2; el.textContent=text.slice(0,i); if(i>=text.length){clearInterval(t); el.innerHTML=html;
    pts.forEach(function(p,k){setTimeout(function(){p.style.transition='opacity .25s';p.style.opacity=1},220*(k+1))});}},28);
})();
</script>'''
page('landing.html', 'Interviewly', landing, landing_css, landing_js)

# ================================================================ auth
auth_css = '''
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:100vh}
.split-form{display:flex;flex-direction:column;padding:28px 48px}
.form{max-width:400px;width:100%;margin:auto 0;display:flex;flex-direction:column;gap:18px;padding:40px 0}
.or{display:flex;align-items:center;gap:12px;color:var(--ink-3);font-size:13px}.or::before,.or::after{content:"";flex:1;border-top:1px solid var(--line)}
.split-art{background:var(--ink) var(--jaali);color:#fff;padding:56px;display:flex;flex-direction:column;justify-content:flex-end;gap:20px}
.split-art ul{list-style:none;display:flex;flex-direction:column;gap:14px;max-width:30em}
.split-art li{display:flex;gap:12px;color:#D3D7EA}.split-art li .i{color:var(--marigold);margin-top:3px}
.approve{max-width:460px;margin:56px auto;padding:28px}
.device{display:flex;gap:14px;align-items:center;padding:14px;border:1px solid var(--line);border-radius:8px;margin:18px 0}
.device-ic{width:40px;height:40px;border-radius:8px;background:var(--indigo-wash);color:var(--indigo);display:grid;place-items:center}
@media(max-width:900px){.split{grid-template-columns:1fr}.split-form{padding:20px 16px}.split-art{padding:36px 20px}}
'''
auth = f'''<main><div class="split">
<div class="split-form">{BRAND}
<form class="form" onsubmit="return false">
<div><h1 class="title">Create your account</h1><p class="muted" style="margin-top:6px">Start with a free 20-minute live trial and one mock interview.</p></div>
<button class="btn btn-quiet btn-lg btn-block" type="button">{icon("google")}Continue with Google</button>
<div class="or">or use your email</div>
<label class="field"><span>Full name</span><input class="input" value="Sara Ahmed"></label>
<label class="field"><span>Email</span><input class="input" type="email" value="sara.ahmed@example.com"></label>
<label class="field"><span>Password</span><input class="input" type="password" value="correcthorse"><small>At least 10 characters.</small></label>
<label class="check"><i class="on">{icon("check","i i-sm")}</i><span>I agree to the <a href="#">terms</a>, <a href="#">privacy policy</a> and <a href="#">acceptable use rules</a>.</span></label>
<button class="btn btn-primary btn-lg btn-block">Create account</button>
<p class="small muted">Already have an account? <a href="#">Sign in</a></p>
</form></div>
<aside class="split-art"><h2 class="display-l" style="max-width:12em">Rehearse the interview before it happens.</h2>
<ul><li>{icon("check")}Questions built from the job description you paste in</li><li>{icon("check")}A score and a stronger answer after every mock interview</li><li>{icon("check")}Prices in rupees, with JazzCash, Easypaisa and Raast</li></ul></aside>
</div>
<section class="panel approve" aria-label="Approve desktop sign-in">
<h2 class="h3">Sign in to the desktop app?</h2>
<p class="muted small" style="margin-top:4px">This page opened because the Interviewly app asked to sign in as you.</p>
<div class="device"><span class="device-ic">{icon("home")}</span><div><b>Windows 11 laptop</b><div class="small muted">Interviewly 0.4.0, requested just now from Lahore</div></div></div>
<p class="small muted">You can use 2 devices. This will be your second.</p>
<div class="row gap-12" style="margin-top:18px"><button class="btn btn-primary">Allow sign-in</button><button class="btn btn-quiet">This wasn't me</button></div>
</section></main>'''
page('auth.html', 'Sign Up', auth, auth_css)

# ================================================================ onboarding
STEPS = [('onboarding-goal.html', 'Your goal'), ('onboarding.html', 'Resume'), ('onboarding-job.html', 'Target job'), ('onboarding-audio.html', 'Audio check')]
def progress(now):
    items = []
    for i, (h, t) in enumerate(STEPS):
        cls = 'done' if i < now else ('now' if i == now else '')
        cur = ' aria-current="step"' if i == now else ''
        items.append(f'<li class="{cls}"{cur}><a href="{h}">{t}</a></li>')
    return '<ol class="progress" aria-label="Setup steps">' + ''.join(items) + '</ol>'
onb_css = '''
.onb{max-width:880px;margin:0 auto;padding:24px 24px 64px}
.progress{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:28px 0 36px;list-style:none}
.progress li{border-top:3px solid var(--line);padding-top:10px;font-weight:700;font-size:14px;color:var(--ink-3)}
.progress li.done{border-color:var(--indigo);color:var(--ink-2)}
.progress li.now{border-color:var(--marigold-strong);color:var(--ink)}
.progress a{color:inherit}
.drop{display:flex;gap:16px;align-items:center;padding:16px 18px;border:1px solid var(--line);border-radius:var(--r-panel);background:var(--surface)}
.file{width:42px;height:48px;border-radius:6px;background:var(--madder-wash);color:var(--madder);display:grid;place-items:center;font-weight:700;font-size:12px}
.profile{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:20px;margin-top:20px}
.kv{display:grid;grid-template-columns:110px 1fr;gap:10px 16px;font-size:14.5px}.kv dt{color:var(--ink-3)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.story{padding:14px 0;border-top:1px solid var(--line-soft);display:flex;gap:12px;justify-content:space-between}
.story:first-child{border-top:0;padding-top:0}
.actions{display:flex;justify-content:space-between;align-items:center;margin-top:28px;gap:12px;flex-wrap:wrap}
@media(max-width:900px){.profile{grid-template-columns:1fr}.progress li{font-size:12px}}
'''
onb = f'''<main class="onb">{BRAND}
{progress(1)}
<h1 class="title">Here's what we found in your resume</h1>
<p class="muted" style="margin-top:6px">Check it now. Answers in practice and live sessions are built from this profile.</p>
<div class="drop" style="margin-top:22px"><span class="file">PDF</span><div style="flex:1"><b>Sara_Ahmed_Frontend_2026.pdf</b><div class="small muted">2 pages, read in 6 seconds</div></div><button class="btn btn-quiet btn-sm">{icon("upload","i i-sm")}Replace file</button></div>
<div class="profile">
<section class="panel"><div class="panel-head"><h2 class="h3">Profile</h2><button class="btn-text btn">Edit</button></div><div class="panel-body">
<dl class="kv"><dt>Current role</dt><dd>Frontend Engineer, Kestrel Pay</dd><dt>Experience</dt><dd>5 years</dd><dt>Location</dt><dd>Lahore, open to remote</dd><dt>Education</dt><dd>BS Computer Science, FAST-NUCES</dd></dl>
<hr class="rule" style="margin:18px 0">
<p class="small muted" style="margin-bottom:8px">Strongest skills</p>
<div class="chips"><span class="tag tag-indigo">React</span><span class="tag tag-indigo">TypeScript</span><span class="tag tag-indigo">Next.js</span><span class="tag tag-plain">Node.js</span><span class="tag tag-plain">PostgreSQL</span><span class="tag tag-plain">Web performance</span><span class="tag tag-plain">Testing</span></div>
</div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Stories worth telling</h2><span class="tag tag-marigold">4 found</span></div><div class="panel-body">
<div class="story"><div><b>Checkout outage during a sale</b><div class="small muted">Ownership, working under pressure</div></div><button class="btn-text btn">Review</button></div>
<div class="story"><div><b>Cut page load time by 40%</b><div class="small muted">Impact, technical depth</div></div><button class="btn-text btn">Review</button></div>
<div class="story"><div><b>Moved payments service to Postgres</b><div class="small muted">Trade-offs, planning</div></div><button class="btn-text btn">Review</button></div>
<div class="story"><div><b>Mentored two junior engineers</b><div class="small muted">Leadership, teamwork</div></div><button class="btn-text btn">Review</button></div>
</div></section>
</div>
<div class="actions"><a class="btn btn-text" href="onboarding-goal.html">Back</a><div class="row gap-12"><span class="small muted">You can change this later in Resumes and jobs.</span><a class="btn btn-primary" href="onboarding-job.html">Looks right, continue</a></div></div>
</main>'''
page('onboarding.html', 'Onboarding', onb, onb_css)

# ================================================================ dashboard
dash_css = '''
.next{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);background:var(--surface);border:1px solid var(--line);border-radius:var(--r-panel);overflow:hidden;margin-bottom:20px}
.next-main{padding:24px 26px;background:var(--ink) var(--jaali);color:#fff;display:flex;flex-direction:column;gap:14px}
.next-main .when{color:#C9CDE3}
.countdown{display:flex;align-items:baseline;gap:8px}.countdown .num{font-size:48px;line-height:1;color:#fff}
.prep{padding:22px 24px}
.prep li{list-style:none;display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line-soft)}
.prep li:first-child{border-top:0}
.tick{width:20px;height:20px;border-radius:50%;border:1.5px solid var(--line-strong);flex:none;display:grid;place-items:center;margin-top:1px}
.tick.on{background:var(--leaf);border-color:var(--leaf);color:#fff}
.score-cell{display:flex;align-items:center;gap:10px}.score-cell .bar{width:72px}
@media(max-width:900px){.next{grid-template-columns:1fr}}
'''
dash = app('dashboard.html', f'''
<div class="page-head"><div><h1 class="title">Good afternoon, Sara</h1><p>Two practice sessions before Thursday will make the biggest difference.</p></div><a class="btn btn-quiet" href="#">{icon("download")}Get the desktop app</a></div>
<section class="next">
<div class="next-main"><span class="small" style="color:#C9CDE3">Next interview</span><h2 class="display-l" style="font-size:30px">Northwind Labs, Senior Frontend Engineer</h2><p class="when">Thursday 5 December, 3:00 pm, with Hamza Rauf</p><div class="countdown"><span class="num">2</span><span>days to go</span></div><div class="row gap-12 wrap"><a class="btn btn-primary" style="background:#fff;color:var(--ink)" href="mock.html">{icon("play")}Practise for this job</a><a class="btn" style="color:#fff;border-color:rgba(255,255,255,.3)" href="resumes.html">View job notes</a></div></div>
<div class="prep"><h3 class="h3" style="margin-bottom:6px">Prep checklist</h3>
<ul><li><span class="tick on">{icon("check","i i-sm")}</span><div><b>Job description added</b><div class="small muted">12 skills matched to your resume</div></div></li>
<li><span class="tick on">{icon("check","i i-sm")}</span><div><b>First mock interview</b><div class="small muted">Scored 82 today</div></div></li>
<li><span class="tick"></span><div><b>Second mock, technical focus</b><div class="small muted">Your weakest area last time</div></div></li>
<li><span class="tick"></span><div><b>Audio and screen-share test</b><div class="small muted">Run it on the laptop you'll use</div></div></li></ul></div>
</section>
<div class="figures" style="margin-bottom:20px">
<div><small>Live hours left</small><div class="num">6 h 40 m</div><small>of 15 h, renews 28 December</small></div>
<div><small>Mock interviews</small><div class="num">12 of 40</div><small>used this month</small></div>
<div><small>Average score</small><div class="num">78</div><small style="color:var(--leaf)">Up 9 in two weeks</small></div>
<div><small>Answer speed</small><div class="num">1.4 s</div><small>median, question to first words</small></div>
</div>
<section class="panel"><div class="panel-head"><h2 class="h3">Recent sessions</h2><a href="history.html" class="small">See all history</a></div>
<div class="table-wrap"><table><thead><tr><th>Session</th><th>Type</th><th>When</th><th>Length</th><th>Score</th></tr></thead><tbody>
<tr><td><div class="strong"><a href="report.html">Northwind Labs, Senior Frontend</a></div><div class="sub">6 questions</div></td><td><span class="tag tag-plain">Mock</span></td><td>Today, 2:10 pm</td><td>21 min</td><td><div class="score-cell"><b>82</b><div class="bar"><b style="width:82%"></b></div></div></td></tr>
<tr><td><div class="strong"><a href="report.html">Orbit Health, Frontend Engineer</a></div><div class="sub">Live interview</div></td><td><span class="tag tag-indigo">Live</span></td><td>Monday, 11:00 am</td><td>47 min</td><td><div class="score-cell"><b>76</b><div class="bar"><b style="width:76%"></b></div></div></td></tr>
<tr><td><div class="strong"><a href="report.html">Behavioral warm-up</a></div><div class="sub">5 questions</div></td><td><span class="tag tag-plain">Mock</span></td><td>Saturday, 8:30 pm</td><td>18 min</td><td><div class="score-cell"><b>71</b><div class="bar"><b style="width:71%"></b></div></div></td></tr>
</tbody></table></div></section>''')
page('dashboard.html', 'Home', dash, dash_css)

# ================================================================ resumes
res_css = '''
.two{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px;align-items:start}
.list a{display:block;padding:14px 18px;border-top:1px solid var(--line-soft);color:var(--ink)}
.list a:hover{background:var(--paper);text-decoration:none}
.list a[aria-current]{background:var(--indigo-wash);box-shadow:inset 3px 0 var(--indigo)}
.list .group{padding:14px 18px 6px;font-weight:700;font-size:13px;color:var(--ink-3)}
.exp{padding:16px 0;border-top:1px solid var(--line-soft)}.exp:first-child{border-top:0;padding-top:0}
.exp ul{margin:8px 0 0 18px;color:var(--ink-2);font-size:14.5px;display:flex;flex-direction:column;gap:4px}
.star{display:grid;grid-template-columns:28px minmax(0,1fr);gap:4px 10px;font-size:14.5px;margin-top:10px}
.star b{color:var(--indigo)}
@media(max-width:900px){.two{grid-template-columns:1fr}}
'''
res = app('resumes.html', f'''
<div class="page-head"><div><h1 class="title">Resumes and jobs</h1><p>Answers use the resume and job you choose for each session.</p></div><div class="row gap-12"><button class="btn btn-quiet">Add job description</button><button class="btn btn-primary">{icon("upload")}Upload resume</button></div></div>
<div class="two">
<nav class="panel list" aria-label="Documents"><div class="group">Resumes</div>
<a href="#" aria-current="true"><b>Frontend 2026</b><div class="small muted">Updated 2 days ago, used in 9 sessions</div></a>
<a href="#"><b>Full-stack, short version</b><div class="small muted">Updated 3 weeks ago</div></a>
<div class="group">Jobs</div>
<a href="#"><b>Northwind Labs</b><div class="small muted">Senior Frontend Engineer</div></a>
<a href="#"><b>Orbit Health</b><div class="small muted">Frontend Engineer</div></a>
<a href="#"><b>Kestrel Pay</b><div class="small muted">Staff Engineer, Payments UI</div></a></nav>
<div class="stack gap-20">
<section class="panel"><div class="panel-head"><div><h2 class="h3">Frontend 2026</h2><p class="small muted">Sara_Ahmed_Frontend_2026.pdf</p></div><div class="row gap-8"><button class="btn btn-quiet btn-sm">Replace file</button><button class="btn btn-danger btn-sm">Delete</button></div></div>
<div class="panel-body">
<p class="small muted" style="margin-bottom:6px">Summary used in answers</p>
<textarea class="input" aria-label="Summary">Frontend engineer with 5 years in fintech and e-commerce. Strongest in React, TypeScript and performance work. Led checkout reliability at Kestrel Pay and mentors junior engineers.</textarea>
<h3 class="h3" style="margin:22px 0 10px">Experience</h3>
<div class="exp"><b>Frontend Engineer, Kestrel Pay</b> <span class="muted small">2022 to now</span><ul><li>Led the fix for an 18-minute checkout outage; no repeat that quarter</li><li>Cut product page load time by 40% with code splitting and image work</li></ul></div>
<div class="exp"><b>Software Engineer, Bazaar Grid</b> <span class="muted small">2020 to 2022</span><ul><li>Built the seller dashboard used by 3,000 merchants</li></ul></div>
</div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Stories</h2><button class="btn btn-text">Add a story</button></div><div class="panel-body">
<b>Checkout outage during a sale</b> <span class="tag tag-plain" style="margin-left:6px">Ownership</span><span class="tag tag-plain" style="margin-left:4px">Pressure</span>
<div class="star"><b>S</b><span>Payment API timeouts blocked about 30% of orders at peak traffic.</span><b>T</b><span>Restore checkout fast without losing orders.</span><b>A</b><span>Rolled back, added a circuit breaker and a retry queue, paired with the payments team.</span><b>R</b><span>All orders recovered the same day; runbook still used.</span></div>
</div></section>
</div></div>''')
page('resumes.html', 'Resumes and Jobs', res, res_css)

# ================================================================ desktop
desk_css = '''
.board{max-width:1240px;margin:0 auto;padding:40px 24px 72px;display:flex;flex-direction:column;gap:20px}
.win{border:1px solid #CBD0DE;border-radius:10px;overflow:hidden;background:var(--paper);box-shadow:0 24px 56px rgba(21,28,63,.14)}
.titlebar{height:36px;display:flex;align-items:center;padding:0 0 0 14px;background:var(--surface);border-bottom:1px solid var(--line);font-size:13px;color:var(--ink-3);font-weight:700}
.winctl{margin-left:auto;display:flex}.winctl span{width:46px;height:36px;display:grid;place-items:center;color:var(--ink-3)}
.win .app{min-height:0}.win .side{position:static;height:auto}
.setup{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:20px}
.level{display:grid;grid-template-columns:120px minmax(0,1fr) 48px;align-items:center;gap:12px;font-weight:700;font-size:14.5px}
.level .who{display:flex;gap:8px;align-items:center}
.lv{display:grid;grid-template-columns:repeat(12,1fr);gap:3px}.lv i{height:10px;border-radius:2px;background:var(--line-soft)}.lv i.on{background:var(--indigo)}
.ok{color:var(--leaf);font-size:13px;text-align:right}
.shield{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:8px;background:var(--leaf-wash)}
.shield .i{color:var(--leaf);margin-top:2px}
.states{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;padding:24px;background:#1C2130 var(--jaali);border-radius:14px}
.states .overlay{width:100%}
.cap{color:#A9AFCB;font-size:13px;margin-top:10px}
.board-h{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
@media(max-width:900px){.setup,.states{grid-template-columns:1fr}.board{padding:24px 12px 48px}}
'''
desk_nav = [('desktop.html', 'play', 'New session'), ('#h', 'clock', 'History'), ('#r', 'doc', 'Resumes and jobs'), ('#s', 'gear', 'Settings')]
setup_main = f'''<div class="page-head" style="margin-bottom:20px"><div><h2 class="title">Set up your interview</h2><p>About a minute. We check your audio before you start.</p></div></div>
<div class="setup">
<section class="panel"><div class="panel-head"><h2 class="h3">Interview</h2></div><div class="panel-body stack gap-16">
<label class="field"><span>Resume</span><div class="input">Frontend 2026 <span class="small muted">updated 2 days ago</span></div></label>
<label class="field"><span>Job</span><div class="input">Northwind Labs, Senior Frontend Engineer {icon("chev","i i-sm")}</div></label>
<div class="field"><span>Mostly</span><div class="seg"><span>Behavioral</span><span class="on">Mixed</span><span>Technical</span></div></div>
<label class="field"><span>Answer in</span><div class="input">English {icon("chev","i i-sm")}</div></label>
</div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Audio and privacy</h2><span class="tag tag-leaf">{icon("check","i i-sm")}Ready</span></div><div class="panel-body stack gap-16">
<div class="level"><span class="who">{icon("speaker")}Interviewer</span><div class="lv"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><i></i><i></i><i></i></div><span class="ok">Good</span></div>
<div class="level"><span class="who">{icon("mic")}You</span><div class="lv"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="ok">Good</span></div>
<div class="shield">{icon("eyeoff")}<div style="flex:1"><b>Hidden from screen share</b><div class="small" style="color:#25553F">Tested on this PC a minute ago. People you share your screen with won't see the assistant.</div></div><span class="switch on" role="switch" aria-checked="true" aria-label="Hide from screen share"></span></div>
<label class="check"><i class="on">{icon("check","i i-sm")}</i><span>I'll follow this interview's rules on AI help and the recording-consent law that applies.</span></label>
</div></section></div>
<div class="row between wrap gap-12" style="margin-top:20px"><span class="small muted">Audio is turned into text as it happens and never stored.</span><div class="row gap-12"><button class="btn btn-quiet">Run screen-share test</button><button class="btn btn-primary">Start session</button></div></div>'''
win = f'''<div class="win"><div class="titlebar">Interviewly<div class="winctl"><span>&#8211;</span><span>&#9633;</span><span>&#10005;</span></div></div>{app("desktop.html", setup_main, desk_nav, True)}</div>'''
desk = f'''<div class="board">
<div class="board-h"><div>{BRAND}<h1 class="display-l" style="margin-top:20px">Desktop app and live assistant</h1></div><a href="index.html">All mockups</a></div>
{win}
<h2 class="title" style="margin-top:28px">The overlay during a call</h2>
<p class="muted" style="max-width:44em">Question first, then a one-line answer with the key phrase highlighted, then up to three points. The badge always shows whether the window is hidden from screen sharing on this computer.</p>
{call(overlay())}
<div class="states">
<div>{overlay("listen", time="02:15")}<p class="cap">Listening, with the interviewer's words as they speak</p></div>
<div>{overlay("think", time="02:21")}<p class="cap">Question found, answer starting</p></div>
<div>{overlay("mac", privacy="maybe", time="00:48")}<p class="cap">On a Mac, an honest warning instead of a promise</p></div>
</div></div>'''
page('desktop.html', 'Desktop App', desk, desk_css)

# ================================================================ mock interview
mock_css = '''
.mock{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:20px;align-items:start}
.asker{padding:28px;background:var(--ink) var(--jaali);color:#fff;border-radius:var(--r-panel)}
.asker .q{font-family:var(--display);font-weight:600;font-size:26px;line-height:1.25;letter-spacing:-0.015em;margin:14px 0 18px;max-width:22em}
.who-row{display:flex;gap:12px;align-items:center;color:#C9CDE3}
.avatar{width:40px;height:40px;border-radius:50%;background:#3A4270;display:grid;place-items:center;font-weight:700;color:#fff}
.steps-dots{display:flex;gap:6px;margin-left:auto}.steps-dots i{width:22px;height:4px;border-radius:2px;background:rgba(255,255,255,.2)}.steps-dots i.on{background:var(--marigold)}
.transcript{padding:20px;font-size:16px;line-height:1.6;color:var(--ink-2);min-height:150px}
.transcript .live{color:var(--ink)}
.rec{display:flex;align-items:center;gap:14px;padding:14px 20px;border-top:1px solid var(--line-soft)}
.recdot{width:12px;height:12px;border-radius:50%;background:var(--madder);box-shadow:0 0 0 4px var(--madder-wash)}
.timer{font-variant-numeric:tabular-nums;font-weight:700}
.need li{list-style:none;padding:12px 0;border-top:1px solid var(--line-soft);font-size:14.5px}.need li:first-child{border-top:0;padding-top:0}
@media(max-width:900px){.mock{grid-template-columns:1fr}.asker .q{font-size:21px}}
'''
mock = app('mock.html', f'''
<div class="page-head"><div><h1 class="title">Mock interview</h1><p>Northwind Labs, Senior Frontend Engineer. Answer out loud as you would in the real interview.</p></div><button class="btn btn-quiet">End and see feedback</button></div>
<div class="mock">
<div class="stack gap-20">
<section class="asker"><div class="who-row"><span class="avatar">AI</span><span>Interviewer, question 3 of 6</span><span class="steps-dots"><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i><i></i></span></div>
<p class="q">How would you improve the performance of a slow React page that your team inherited?</p>
<div class="row gap-12 wrap"><button class="btn btn-quiet btn-sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.3)">Repeat question</button><button class="btn btn-quiet btn-sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.3)">Skip</button></div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Your answer</h2><span class="tag tag-plain">Speaking pace: steady</span></div>
<p class="transcript">First I'd measure before changing anything, so I'd open the React Profiler and run Lighthouse on the slowest route. <span class="live">On our product page at Kestrel Pay, that showed the chart library was most of the bundle, so I</span><span class="caret" style="background:var(--indigo)"></span></p>
<div class="rec"><span class="recdot"></span><span class="timer">01:12</span><span class="small muted">Aim for about 2 minutes</span><span style="margin-left:auto" class="row gap-8"><button class="btn btn-quiet btn-sm">Pause</button><button class="btn btn-primary btn-sm">Finish answer</button></span></div></section>
</div>
<aside class="panel"><div class="panel-head"><h2 class="h3">What this role looks for</h2></div><div class="panel-body"><ul class="need">
<li><b>Performance work at scale</b><div class="small muted">Named three times in the job description</div></li>
<li><b>Measuring before optimising</b><div class="small muted">Good place to mention the Profiler and Lighthouse</div></li>
<li><b>Your related story</b><div class="small muted">Cut page load time by 40% at Kestrel Pay</div></li>
</ul></div></aside>
</div>''')
page('mock.html', 'Mock Interview', mock, mock_css)

# ================================================================ history
hist_css = '''
.filters{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px}
.search{display:flex;align-items:center;gap:8px;height:42px;padding:0 12px;border:1px solid var(--line-strong);border-radius:var(--r-input);background:var(--surface);min-width:280px;color:var(--ink-3)}
.score-cell{display:flex;align-items:center;gap:10px}.score-cell .bar{width:80px}
'''
rows = [('Northwind Labs, Senior Frontend', 'Mock', 'Today, 2:10 pm', '21 min', 82), ('Orbit Health, Frontend Engineer', 'Live', 'Mon 1 Dec, 11:00 am', '47 min', 76),
        ('Behavioral warm-up', 'Mock', 'Sat 29 Nov, 8:30 pm', '18 min', 71), ('Kestrel Pay, Staff Engineer', 'Live', 'Thu 27 Nov, 4:00 pm', '52 min', 74),
        ('System design practice', 'Mock', 'Tue 25 Nov, 9:15 pm', '26 min', 63), ('Northwind Labs, screening call', 'Live', 'Mon 24 Nov, 10:30 am', '22 min', 80)]
trs = ''.join(f'<tr><td><div class="strong"><a href="report.html">{n}</a></div></td><td><span class="tag {"tag-indigo" if t=="Live" else "tag-plain"}">{t}</span></td><td>{w}</td><td>{l}</td><td><div class="score-cell"><b>{s}</b><div class="bar{" warn" if s<70 else ""}"><b style="width:{s}%"></b></div></div></td><td class="right"><button class="btn btn-text btn-sm">Delete</button></td></tr>' for n, t, w, l, s in rows)
hist = app('history.html', f'''
<div class="page-head"><div><h1 class="title">History</h1><p>Transcripts are deleted after 30 days. You can change this in Settings.</p></div></div>
<div class="filters"><label class="search">{icon("search")}<span>Search by company or question</span></label><div class="seg"><span class="on">All</span><span>Live</span><span>Mock</span></div><div class="input" style="width:auto;gap:24px">Last 30 days {icon("chev","i i-sm")}</div></div>
<section class="panel"><div class="table-wrap"><table><thead><tr><th>Session</th><th>Type</th><th>When</th><th>Length</th><th>Score</th><th></th></tr></thead><tbody>{trs}</tbody></table></div></section>''')
page('history.html', 'History', hist, hist_css)

# ================================================================ report
rep_css = '''
.rep{display:grid;grid-template-columns:320px minmax(0,1fr);gap:20px;align-items:start}
.big{display:flex;align-items:baseline;gap:8px}.big .num{font-size:64px;line-height:1}
.crit{display:grid;grid-template-columns:130px minmax(0,1fr) 30px;gap:10px;align-items:center;font-size:14.5px;padding:7px 0}
.fb li{list-style:none;display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line-soft)}.fb li:first-child{border-top:0;padding-top:0}
.dotk{width:22px;height:22px;border-radius:6px;display:grid;place-items:center;flex:none}
.qa{border-top:1px solid var(--line-soft);padding:18px 20px}
.qa summary{display:flex;justify-content:space-between;gap:16px;font-weight:700;cursor:pointer;list-style:none}
.qa summary::-webkit-details-marker{display:none}
.better{margin-top:12px;padding:14px 16px;border-left:3px solid var(--marigold);background:var(--marigold-wash);border-radius:0 8px 8px 0;font-size:14.5px}
@media(max-width:900px){.rep{grid-template-columns:1fr}}
'''
rep = app('history.html', f'''
<div class="page-head"><div><a href="history.html" class="small">History</a><h1 class="title" style="margin-top:4px">Northwind Labs, mock interview</h1><p>Today at 2:10 pm, 21 minutes, 6 questions</p></div><div class="row gap-12"><button class="btn btn-quiet">Delete session</button><a class="btn btn-primary" href="mock.html">Practise weak answers</a></div></div>
<div class="rep">
<div class="stack gap-20">
<section class="panel panel-body"><p class="small muted">Overall score</p><div class="big"><span class="num">78</span><span class="muted">out of 100</span></div><p class="small" style="color:var(--leaf);margin-top:6px">Up 7 on your last mock</p>
<hr class="rule" style="margin:18px 0 10px">
<div class="crit"><span>Structure</span><div class="bar"><b style="width:84%"></b></div><b>84</b></div>
<div class="crit"><span>Relevance</span><div class="bar"><b style="width:80%"></b></div><b>80</b></div>
<div class="crit"><span>Technical depth</span><div class="bar"><b style="width:72%"></b></div><b>72</b></div>
<div class="crit"><span>Clarity</span><div class="bar"><b style="width:79%"></b></div><b>79</b></div>
<div class="crit"><span>Pace</span><div class="bar warn"><b style="width:66%"></b></div><b>66</b></div></section>
</div>
<div class="stack gap-20">
<section class="panel"><div class="panel-head"><h2 class="h3">What to keep, and what to work on</h2></div><div class="panel-body"><ul class="fb">
<li><span class="dotk" style="background:var(--leaf-wash);color:var(--leaf)">{icon("check","i i-sm")}</span><span>Your behavioral answers followed a clear structure and ended with a measurable result.</span></li>
<li><span class="dotk" style="background:var(--leaf-wash);color:var(--leaf)">{icon("check","i i-sm")}</span><span>The checkout outage story showed ownership well. Use it again.</span></li>
<li><span class="dotk" style="background:var(--marigold-wash);color:#7A5600">{icon("alert","i i-sm")}</span><span>Technical answers stayed general. Name the trade-offs you weighed and why you chose one.</span></li>
<li><span class="dotk" style="background:var(--marigold-wash);color:#7A5600">{icon("alert","i i-sm")}</span><span>You spoke at about 190 words a minute in two answers. Around 150 is easier to follow.</span></li></ul></div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Question by question</h2></div>
<details class="qa" open><summary><span>How would you improve the performance of a slow React page?</span><span style="color:#8A5F00">64</span></summary>
<p class="muted" style="margin-top:8px">You named memoisation and code splitting but didn't say how you would find the problem first.</p>
<div class="better"><b>A stronger answer:</b> start by measuring with the React Profiler and Lighthouse, fix the biggest cost first (on your product page, a 400 KB chart bundle), then memoise long lists, and confirm the gain with before-and-after numbers.</div></details>
<details class="qa"><summary><span>Tell me about a time you handled a production incident.</span><span style="color:var(--leaf)">88</span></summary></details>
<details class="qa"><summary><span>Why do you want to work at Northwind Labs?</span><span style="color:var(--leaf)">81</span></summary></details>
</section></div></div>''')
page('report.html', 'Session Report', rep, rep_css)

# ================================================================ billing
bill_css = '''
.bill{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:20px;align-items:start}
.planline{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
.usage{margin-top:20px}.usage .bar{height:10px;margin:10px 0 8px}
.packs2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pack{border:1px solid var(--line);border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
.pack .num{font-size:22px}
.ledger td{padding:11px 20px}
.plus{color:var(--leaf);font-weight:700}.minus{color:var(--ink-2);font-weight:700}
@media(max-width:900px){.bill{grid-template-columns:1fr}.packs2{grid-template-columns:1fr}}
'''
bill = app('billing.html', f'''
<div class="page-head"><div><h1 class="title">Plan and billing</h1><p>Prices in rupees. Cancel any time; your plan stays active until the end of the period.</p></div></div>
<div class="bill"><div class="stack gap-20">
<section class="panel panel-body"><div class="planline"><div><p class="small muted">Current plan</p><h2 class="display-l" style="font-size:30px;margin-top:2px">Pro</h2><p class="muted">Rs 6,000 a month, renews on 28 December with Visa ending 4821</p></div><a class="btn btn-quiet btn-sm" href="landing.html#pricing">Change plan</a></div>
<div class="usage"><div class="row between"><b>8 h 20 m used of 15 h</b><span class="muted small">6 h 40 m left</span></div><div class="bar"><b style="width:56%"></b></div><span class="small muted">Includes 1 h 10 m rolled over from November. Mock interviews: 12 of 40 used.</span></div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Hours history</h2></div><div class="table-wrap ledger"><table><tbody>
<tr><td>Orbit Health, live interview</td><td class="muted">1 Dec</td><td class="right minus">&#8722;47 min</td></tr>
<tr><td>Pro plan, December hours</td><td class="muted">28 Nov</td><td class="right plus">+15 h</td></tr>
<tr><td>Rolled over from November</td><td class="muted">28 Nov</td><td class="right plus">+1 h 10 m</td></tr>
<tr><td>Kestrel Pay, live interview</td><td class="muted">27 Nov</td><td class="right minus">&#8722;52 min</td></tr>
</tbody></table></div></section>
</div><div class="stack gap-20">
<section class="panel"><div class="panel-head"><h2 class="h3">Need more hours?</h2></div><div class="panel-body"><div class="packs2">
<div class="pack"><span class="num">3 hours</span><span class="muted small">Rs 2,000, valid 12 months</span><button class="btn btn-quiet btn-sm" style="margin-top:8px">Buy 3 hours</button></div>
<div class="pack"><span class="num">10 hours</span><span class="muted small">Rs 5,500, valid 12 months</span><button class="btn btn-quiet btn-sm" style="margin-top:8px">Buy 10 hours</button></div>
</div><p class="small muted" style="margin-top:12px">Pay with a card, JazzCash, Easypaisa or Raast.</p></div></section>
<section class="panel"><div class="panel-head"><h2 class="h3">Invoices</h2></div><div class="table-wrap"><table><tbody>
<tr><td>28 Nov 2026</td><td>Pro, monthly</td><td class="right">Rs 6,000</td><td class="right"><a href="#">PDF</a></td></tr>
<tr><td>28 Oct 2026</td><td>Pro, monthly</td><td class="right">Rs 6,000</td><td class="right"><a href="#">PDF</a></td></tr>
<tr><td>14 Oct 2026</td><td>3-hour pack</td><td class="right">Rs 2,000</td><td class="right"><a href="#">PDF</a></td></tr>
</tbody></table></div></section>
<section class="panel panel-body"><h2 class="h3">Cancel plan</h2><p class="small muted" style="margin:4px 0 12px">You keep Pro until 28 December. Hours from packs stay valid.</p><button class="btn btn-danger btn-sm">Cancel plan</button></section>
</div></div>''')
page('billing.html', 'Plan and Billing', bill, bill_css)

# ================================================================ settings
set_css = '''
.settings{display:grid;grid-template-columns:200px minmax(0,1fr);gap:28px;align-items:start}
.subnav{position:sticky;top:24px;display:flex;flex-direction:column;gap:2px}
.subnav a{padding:8px 10px;border-radius:6px;color:var(--ink-2);font-weight:700;font-size:14.5px}
.subnav a[aria-current]{background:var(--surface);color:var(--ink);box-shadow:inset 3px 0 var(--indigo)}
.setrow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:center;padding:16px 20px;border-top:1px solid var(--line-soft)}
.setrow:first-of-type{border-top:0}
.setrow p{color:var(--ink-3);font-size:14px;margin-top:2px}
.range{width:180px;height:6px;border-radius:999px;background:linear-gradient(90deg,var(--indigo) 70%,var(--line-soft) 70%);position:relative}
.range::after{content:"";position:absolute;left:70%;top:50%;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--indigo);transform:translate(-50%,-50%)}
.keys{display:flex;gap:4px}
.status-ok{display:flex;gap:8px;align-items:center;color:var(--leaf);font-weight:700;font-size:14px}
@media(max-width:900px){.settings{grid-template-columns:1fr}.subnav{position:static;flex-direction:row;flex-wrap:wrap}.setrow{grid-template-columns:1fr}}
'''
sets = app('settings.html', f'''
<div class="page-head"><div><h1 class="title">Settings</h1><p>Changes save automatically and apply to your next session.</p></div></div>
<div class="settings"><nav class="subnav" aria-label="Settings sections"><a href="#answers" aria-current="true">Answers</a><a href="#overlay">Overlay</a><a href="#keys">Shortcuts</a><a href="#share">Screen sharing</a><a href="#data">Privacy and data</a><a href="#devices">Devices</a></nav>
<div class="stack gap-20">
<section class="panel" id="answers"><div class="panel-head"><h2 class="h3">Answers</h2></div>
<div class="setrow"><div><b>Answer style</b><p>How much the assistant writes for each question.</p></div><div class="seg"><span class="on">Short</span><span>Detailed</span><span>STAR</span></div></div>
<div class="setrow"><div><b>Answer language</b><p>Questions can be in any supported language.</p></div><div class="input" style="width:180px">English {icon("chev","i i-sm")}</div></div>
<div class="setrow" style="grid-template-columns:1fr"><div><b>Your instructions</b><p>Added to every answer. Up to 2,000 characters.</p></div><textarea class="input" aria-label="Your instructions">Keep answers under 120 words. I prefer examples from Kestrel Pay. Avoid jargon unless the question is technical.</textarea></div></section>
<section class="panel" id="overlay"><div class="panel-head"><h2 class="h3">Overlay</h2></div>
<div class="setrow"><div><b>Opacity</b><p>Lower it to see more of the call behind the window.</p></div><div class="range" aria-label="Opacity 70%"></div></div>
<div class="setrow"><div><b>Text size</b></div><div class="seg"><span>14</span><span class="on">16</span><span>18</span><span>22</span></div></div></section>
<section class="panel" id="keys"><div class="panel-head"><h2 class="h3">Shortcuts</h2><button class="btn btn-text btn-sm">Reset</button></div>
<div class="setrow"><b>Ask now</b><span class="keys"><kbd>Ctrl</kbd><kbd>Enter</kbd></span></div>
<div class="setrow"><b>Shorter answer</b><span class="keys"><kbd>Ctrl</kbd><kbd>S</kbd></span></div>
<div class="setrow"><b>Hide or show overlay</b><span class="keys"><kbd>Ctrl</kbd><kbd>H</kbd></span></div></section>
<section class="panel" id="share"><div class="panel-head"><h2 class="h3">Screen sharing</h2></div>
<div class="setrow"><div><b>Hide the assistant from screen share</b><p>Works on Windows 10 (version 2004 or later) and Windows 11. On a Mac, some meeting apps can still capture the window.</p></div><span class="switch on" role="switch" aria-checked="true" aria-label="Hide the assistant from screen share"></span></div>
<div class="setrow"><div><span class="status-ok">{icon("check","i i-sm")}Hidden on this PC</span><p>Last tested today at 1:58 pm with a full-screen share.</p></div><button class="btn btn-quiet btn-sm">Test again</button></div></section>
<section class="panel" id="data"><div class="panel-head"><h2 class="h3">Privacy and data</h2></div>
<div class="setrow"><div><b>Keep transcripts for</b><p>Audio is never stored. Reports are deleted with their transcript.</p></div><div class="seg"><span>Don't keep</span><span>7 days</span><span class="on">30 days</span><span>90 days</span></div></div>
<div class="setrow"><div><b>Download your data</b><p>We email a link within an hour.</p></div><button class="btn btn-quiet btn-sm">Request download</button></div>
<div class="setrow"><div><b>Delete account</b><p>Removes your resumes, sessions and settings within 30 days.</p></div><button class="btn btn-danger btn-sm">Delete account</button></div></section>
<section class="panel" id="devices"><div class="panel-head"><h2 class="h3">Devices</h2><span class="small muted">2 of 2 in use</span></div>
<div class="setrow"><div><b>Windows 11 laptop</b><p>This device. Last used today in Lahore.</p></div><span class="tag tag-leaf">Current</span></div>
<div class="setrow"><div><b>MacBook Air, macOS 15</b><p>Last used 3 days ago.</p></div><button class="btn btn-quiet btn-sm">Sign out device</button></div></section>
</div></div>''')
page('settings.html', 'Settings', sets, set_css)

# ================================================================ admin
adm_css = '''
.charts{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:20px;margin:20px 0}
.chart{padding:18px 20px}
.chart svg{width:100%;height:auto;margin-top:12px}
.legend{display:flex;gap:16px;font-size:13px;color:var(--ink-3);margin-top:4px}
.legend i{display:inline-block;width:10px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}
.provider{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line-soft);font-size:14.5px}
.provider:first-of-type{border-top:0}
@media(max-width:900px){.charts{grid-template-columns:1fr}}
'''
adm_nav = [('admin.html', 'chart', 'Overview'), ('#u', 'users', 'Users'), ('#p', 'card', 'Payments'), ('#r', 'route', 'AI routing'), ('#f', 'flag', 'Feature flags'), ('#a', 'doc', 'Audit log')]
pts = [86, 84, 85, 83, 82, 84, 81, 80, 82, 79, 80, 78, 79, 77]
w, h, pad = 560, 180, 28
xs = [pad + i * (w - 2 * pad) / (len(pts) - 1) for i in range(len(pts))]
ys = [h - pad - (p - 70) * (h - 2 * pad) / 20 for p in pts]
line = ' '.join(f'{x:.1f},{y:.1f}' for x, y in zip(xs, ys))
target_y = h - pad - (85 - 70) * (h - 2 * pad) / 20
grid = ''.join(f'<line x1="{pad}" x2="{w-pad}" y1="{h-pad-(v-70)*(h-2*pad)/20:.1f}" y2="{h-pad-(v-70)*(h-2*pad)/20:.1f}" stroke="#E9EBF2"/><text x="{pad-6}" y="{h-pad-(v-70)*(h-2*pad)/20+4:.1f}" font-size="11" fill="#6B7190" text-anchor="end">{v}</text>' for v in (70, 75, 80, 85, 90))
chart = f'''<svg viewBox="0 0 {w} {h}" role="img" aria-label="AI and speech cost per interview hour, last 14 days, falling from Rs 86 to Rs 77, below the Rs 85 target since day 5">{grid}<line x1="{pad}" x2="{w-pad}" y1="{target_y:.1f}" y2="{target_y:.1f}" stroke="#B23A2E" stroke-dasharray="4 4"/><text x="{w-pad}" y="{target_y-6:.1f}" font-size="11" fill="#B23A2E" text-anchor="end">Target Rs 85</text><polyline points="{line}" fill="none" stroke="#2E3FA3" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="{xs[-1]:.1f}" cy="{ys[-1]:.1f}" r="4" fill="#2E3FA3"/><text x="{xs[-1]-8:.1f}" y="{ys[-1]+18:.1f}" font-size="12" font-weight="700" fill="#151C3F" text-anchor="end">Rs 77</text><text x="{pad}" y="{h-6}" font-size="11" fill="#6B7190">20 Nov</text><text x="{w-pad}" y="{h-6}" font-size="11" fill="#6B7190" text-anchor="end">3 Dec</text></svg>'''
adm_rows = [('Sara Ahmed', 'Pro', '8 h 20 m', 'Rs 640', ''), ('Bilal Qureshi', 'Premium', '27 h 10 m', 'Rs 3,830', '<span class="tag tag-marigold">Near cap</span>'),
            ('Ayesha Malik', 'Basic', '1 h 05 m', 'Rs 80', ''), ('Usman Tariq', 'Pro', '14 h 50 m', 'Rs 1,170', '<span class="tag tag-madder">2 devices, 1 hour apart</span>'), ('Hira Javed', 'Hour pack', '2 h 30 m', 'Rs 200', '')]
atrs = ''.join(f'<tr><td class="strong">{a}</td><td>{b}</td><td>{c}</td><td>{d}</td><td>{e}</td><td class="right"><button class="btn btn-text btn-sm">Open</button></td></tr>' for a, b, c, d, e in adm_rows)
adm = app('admin.html', f'''
<div class="page-head"><div><h1 class="title">Overview</h1><p>Today, updated a minute ago. Transcripts are hidden; opening one needs a reason and is logged.</p></div><div class="seg"><span>Today</span><span class="on">30 days</span><span>Year</span></div></div>
<div class="figures">
<div><small>Monthly revenue</small><div class="num">Rs 2.31M</div><small style="color:var(--leaf)">Up 12% on November</small></div>
<div><small>Paying subscribers</small><div class="num">412</div><small>38 trials converting this week</small></div>
<div><small>Live sessions now</small><div class="num">9</div><small>of a 50-stream speech limit</small></div>
<div><small>Answer speed</small><div class="num">1.38 s</div><small>median; 95th percentile 2.6 s</small></div>
</div>
<div class="charts">
<section class="panel chart"><h2 class="h3">AI and speech cost per interview hour</h2><p class="legend"><span><i style="background:var(--indigo)"></i>Daily average</span><span><i style="background:var(--madder)"></i>Target</span></p>{chart}</section>
<section class="panel chart"><h2 class="h3">Providers</h2><p class="small muted">Last hour</p><div style="margin-top:10px">
<div class="provider"><span><b>Soniox</b> <span class="muted small">speech</span></span><span class="small muted">2.1% errors</span><span class="tag tag-leaf">Healthy</span></div>
<div class="provider"><span><b>Deepgram</b> <span class="muted small">speech fallback</span></span><span class="small muted">idle</span><span class="tag tag-plain">Standby</span></div>
<div class="provider"><span><b>Fast model</b> <span class="muted small">answers</span></span><span class="small muted">0.52 s first token</span><span class="tag tag-leaf">Healthy</span></div>
<div class="provider"><span><b>Strong model</b> <span class="muted small">coding, design</span></span><span class="small muted">1.9 s first token</span><span class="tag tag-marigold">Slow</span></div>
</div></section></div>
<section class="panel"><div class="panel-head"><h2 class="h3">Users to review</h2><a class="small" href="#">All users</a></div><div class="table-wrap"><table><thead><tr><th>User</th><th>Plan</th><th>Used this month</th><th>Cost to serve</th><th>Flags</th><th></th></tr></thead><tbody>{atrs}</tbody></table></div></section>''', adm_nav, False)
page('admin.html', 'Admin', adm, adm_css)

# ================================================================ sign in and reset
signin = f"""<main><div class="split">
<div class="split-form">{BRAND}
<form class="form" onsubmit="return false" aria-describedby="signin-error">
<div><h1 class="title">Sign in</h1><p class="muted" style="margin-top:6px">Welcome back. Your sessions and resumes are where you left them.</p></div>
<button class="btn btn-quiet btn-lg btn-block" type="button">{icon("google")}Continue with Google</button>
<div class="or">or use your email</div>
<div class="alert alert-error" id="signin-error" role="alert">{icon("alert")}<span>That email and password don't match. Try again, or reset your password.</span></div>
<label class="field"><span>Email</span><input class="input" type="email" value="sara.ahmed@example.com" autocomplete="email"></label>
<label class="field"><span>Password</span><input class="input input-error" type="password" value="wrongpass1" aria-invalid="true" autocomplete="current-password"></label>
<div class="row between"><label class="check"><i class="on">{icon("check","i i-sm")}</i><span>Keep me signed in</span></label><a href="#reset" class="small">Forgot password?</a></div>
<button class="btn btn-primary btn-lg btn-block">Sign in</button>
<p class="small muted">New here? <a href="auth.html">Create an account</a></p>
</form></div>
<aside class="split-art"><h2 class="display-l" style="max-width:12em">Two days to Northwind Labs.</h2><ul><li>{icon("check")}Your next mock interview is ready</li><li>{icon("check")}6 h 40 m of live time left this month</li></ul></aside>
</div>
<div class="reset-row">
<section class="panel approve" id="reset" aria-label="Reset your password"><h2 class="h3">Reset your password</h2><p class="muted small" style="margin:4px 0 16px">We'll email you a link that works for 30 minutes.</p>
<label class="field"><span>Email</span><input class="input" type="email" value="sara.ahmed@example.com"></label><button class="btn btn-primary" style="margin-top:16px">Send reset link</button></section>
<section class="panel approve" aria-label="Email sent"><span class="device-ic" style="background:var(--leaf-wash);color:var(--leaf)">{icon("check")}</span><h2 class="h3" style="margin-top:14px">Check your email</h2><p class="muted small" style="margin-top:4px">If sara.ahmed@example.com has an account, a reset link is on its way. It works for 30 minutes.</p><div class="row gap-12" style="margin-top:18px"><button class="btn btn-quiet">Resend link</button><a class="btn btn-text" href="signin.html">Back to sign in</a></div></section>
</div></main>"""
page('signin.html', 'Sign In', signin, auth_css + """
.alert{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:8px;font-size:14px}
.alert-error{background:var(--madder-wash);color:#8A2A20}.alert-error .i{margin-top:1px}
.input-error{border-color:var(--madder);box-shadow:0 0 0 3px var(--madder-wash)}
.reset-row{display:grid;grid-template-columns:1fr 1fr;gap:20px;max-width:980px;margin:56px auto;padding:0 24px}
.reset-row .approve{margin:0;width:100%;max-width:none}
@media(max-width:900px){.reset-row{grid-template-columns:1fr;padding:0 16px}}
""")

# ================================================================ onboarding: goal
goal = f"""<main class="onb">{BRAND}
{progress(0)}
<h1 class="title">What are you preparing for?</h1>
<p class="muted" style="margin-top:6px">We'll shape practice sessions and reminders around it.</p>
<fieldset class="choices"><legend class="sr-only">Your goal</legend>
<label class="choice on"><span class="radio on"></span><span><b>I have an interview scheduled</b><small>We'll count down and suggest what to practise each day.</small></span></label>
<label class="choice"><span class="radio"></span><span><b>I'm applying and want to practise</b><small>Regular mock interviews for the kind of roles you want.</small></span></label>
<label class="choice"><span class="radio"></span><span><b>I'm changing careers</b><small>Help telling your story for a new field.</small></span></label>
</fieldset>
<div class="two-fields">
<label class="field"><span>Role you're interviewing for</span><input class="input" value="Senior Frontend Engineer"></label>
<label class="field"><span>Interview date <span class="muted" style="font-weight:400">(optional)</span></span><input class="input" value="Thursday 5 December 2026, 3:00 pm"></label>
</div>
<div class="actions"><span></span><a class="btn btn-primary" href="onboarding.html">Continue</a></div>
</main>"""
GOAL_CSS = onb_css + """
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.choices{border:0;display:flex;flex-direction:column;gap:10px;margin-top:24px}
.choice{display:flex;gap:14px;align-items:flex-start;padding:16px 18px;border:1px solid var(--line-strong);border-radius:var(--r-panel);background:var(--surface);cursor:pointer}
.choice.on{border-color:var(--indigo);box-shadow:0 0 0 3px var(--indigo-wash)}
.choice small{display:block;color:var(--ink-3);font-size:14px;margin-top:2px}
.radio{width:20px;height:20px;border-radius:50%;border:1.5px solid var(--line-strong);flex:none;margin-top:2px;position:relative}
.radio.on{border-color:var(--indigo)}.radio.on::after{content:"";position:absolute;inset:4px;border-radius:50%;background:var(--indigo)}
.two-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:24px}
@media(max-width:900px){.two-fields{grid-template-columns:1fr}}
"""
page('onboarding-goal.html', 'Onboarding: Goal', goal, GOAL_CSS)

# ================================================================ onboarding: job
job = f"""<main class="onb">{BRAND}
{progress(2)}
<h1 class="title">Add the job you're interviewing for</h1>
<p class="muted" style="margin-top:6px">Paste the job description. Practice questions and live answers will focus on what it asks for.</p>
<div class="stack gap-16" style="margin-top:22px">
<label class="field"><span>Company and role</span><input class="input" value="Northwind Labs, Senior Frontend Engineer"></label>
<label class="field"><span>Job description</span><textarea class="input" style="min-height:150px">We're looking for a senior frontend engineer to lead performance work across our checkout and account pages. You'll own Core Web Vitals, mentor two engineers, and work closely with design on an accessible component library. Experience with React, TypeScript, Next.js and GraphQL is expected…</textarea><small>Or paste a link to the job post.</small></label>
</div>
<section class="panel match"><div class="panel-head"><h2 class="h3">How your resume matches</h2><span class="tag tag-leaf">12 of 15 skills</span></div><div class="panel-body">
<p class="small muted" style="margin-bottom:8px">Strong matches</p><div class="chips"><span class="tag tag-indigo">React</span><span class="tag tag-indigo">TypeScript</span><span class="tag tag-indigo">Next.js</span><span class="tag tag-indigo">Web performance</span><span class="tag tag-indigo">Mentoring</span><span class="tag tag-plain">+7 more</span></div>
<p class="small muted" style="margin:16px 0 8px">Worth preparing for</p><div class="chips"><span class="tag tag-marigold">GraphQL</span><span class="tag tag-marigold">Accessibility audits</span><span class="tag tag-marigold">Design systems</span></div>
</div></section>
<div class="actions"><a class="btn btn-text" href="onboarding.html">Back</a><a class="btn btn-primary" href="onboarding-audio.html">Continue</a></div>
</main>"""
page('onboarding-job.html', 'Onboarding: Target Job', job, onb_css + ".match{margin-top:20px}")

# ================================================================ onboarding: audio
aud = f"""<main class="onb">{BRAND}
{progress(3)}
<h1 class="title">Check your audio and screen sharing</h1>
<p class="muted" style="margin-top:6px">Do this on the computer you'll use for the interview. It takes about a minute.</p>
<div class="stack gap-12" style="margin-top:22px">
<section class="panel checkrow"><span class="ck ok">{icon("check")}</span><div><b>Interviewer audio</b><p>We heard the test sound through your speakers.</p></div><button class="btn btn-quiet btn-sm">Play again</button></section>
<section class="panel checkrow"><span class="ck ok">{icon("check")}</span><div><b>Your microphone</b><p>Headset microphone, good level.</p></div><button class="btn btn-quiet btn-sm">Change</button></section>
<section class="panel checkrow"><span class="ck ok">{icon("check")}</span><div><b>Hidden from screen share</b><p>Windows 11 left the assistant out of a full-screen capture.</p></div><button class="btn btn-quiet btn-sm">Test again</button></section>
<section class="panel checkrow"><span class="ck wait"></span><div><b>Try it in your meeting app</b><p>Optional. Share your screen in a test Zoom, Teams or Meet call and confirm the assistant isn't visible to the other side.</p></div><button class="btn btn-quiet btn-sm">How to test</button></section>
</div>
<div class="actions"><a class="btn btn-text" href="onboarding-job.html">Back</a><a class="btn btn-primary" href="dashboard.html">Finish setup</a></div>
</main>"""
page('onboarding-audio.html', 'Onboarding: Audio Check', aud, onb_css + """
.checkrow{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:14px;align-items:center;padding:16px 18px}
.checkrow p{color:var(--ink-3);font-size:14px}
.ck{width:28px;height:28px;border-radius:50%;display:grid;place-items:center}
.ck.ok{background:var(--leaf);color:#fff}.ck.ok .i{width:15px;height:15px;stroke-width:3}
.ck.wait{border:1.5px dashed var(--line-strong)}
@media(max-width:900px){.checkrow{grid-template-columns:32px minmax(0,1fr)}.checkrow .btn{grid-column:2;justify-self:start}}
""")

# ================================================================ states
def frame(title, note, inner):
    return f'<figure class="st"><figcaption><b>{title}</b><span class="muted small">{note}</span></figcaption>{inner}</figure>'

empty_hist = '<section class="panel empty"><span class="empty-ic">' + icon("clock") + '</span><h3 class="h3">No sessions yet</h3><p>Your first mock interview takes about 20 minutes and ends with a score and feedback.</p><a class="btn btn-primary" href="mock.html">Start a mock interview</a></section>'
empty_res = '<section class="panel empty"><span class="empty-ic">' + icon("doc") + '</span><h3 class="h3">Add your resume</h3><p>Answers are built from your own experience. PDF or Word, up to 5 MB.</p><button class="btn btn-primary">' + icon("upload") + 'Upload resume</button></section>'
loading_rep = '<section class="panel panel-body" aria-busy="true"><div class="row gap-12" style="margin-bottom:18px"><span class="spinner" aria-hidden="true"></span><b>Writing your report</b><span class="muted small">usually under a minute</span></div><div class="skel" style="width:40%"></div><div class="skel" style="width:90%"></div><div class="skel" style="width:75%"></div><div class="skel" style="width:82%"></div></section>'
loading_res = '<section class="panel panel-body" aria-busy="true"><b>Reading your resume</b><ol class="steps-list"><li class="ok">' + icon("check","i i-sm") + 'Text extracted from 2 pages</li><li class="ok">' + icon("check","i i-sm") + 'Experience and skills found</li><li class="run"><span class="spinner sm" aria-hidden="true"></span>Finding stories worth telling</li></ol></section>'
err_perm = '<section class="panel panel-body"><div class="err-h"><span class="err-ic">' + icon("speaker") + '</span><div><h3 class="h3">Interviewly can\'t hear the interviewer</h3><p>macOS is blocking system audio. Open System Settings, go to Privacy and Security, then Screen and System Audio Recording, and turn on Interviewly.</p></div></div><div class="row gap-12 wrap" style="margin-top:16px"><button class="btn btn-primary">Open System Settings</button><button class="btn btn-quiet">Check again</button></div></section>'
err_pay = '<section class="panel panel-body"><div class="err-h"><span class="err-ic">' + icon("card") + '</span><div><h3 class="h3">Your payment didn\'t go through</h3><p>Your bank declined the Rs 6,000 renewal. You keep Pro until 31 December; we\'ll try again on 30 December.</p></div></div><div class="row gap-12 wrap" style="margin-top:16px"><button class="btn btn-primary">Pay another way</button><button class="btn btn-quiet">Update card</button></div></section>'
err_hours = '<section class="panel panel-body"><div class="err-h"><span class="err-ic warn">' + icon("clock") + '</span><div><h3 class="h3">You\'re out of live hours</h3><p>Mock interviews still work. Add hours to use the live assistant again.</p></div></div><div class="row gap-12 wrap" style="margin-top:16px"><button class="btn btn-primary">Buy 3 hours for Rs 2,000</button><button class="btn btn-quiet">See plans</button></div></section>'
err_file = '<section class="panel panel-body"><div class="err-h"><span class="err-ic">' + icon("doc") + '</span><div><h3 class="h3">We couldn\'t read this file</h3><p>Resume_scan.pdf is a scanned image, so it has no text to read. Upload a PDF with selectable text, or a Word document.</p></div></div><div class="row gap-12 wrap" style="margin-top:16px"><button class="btn btn-primary">' + icon("upload") + 'Upload another file</button></div></section>'
err_win = '<section class="panel panel-body"><div class="err-h"><span class="err-ic warn">' + icon("eyeoff") + '</span><div><h3 class="h3">This PC can\'t hide the assistant</h3><p>Windows 10 version 1909 shows a black box instead of hiding the window. Update to version 2004 or later to use this option.</p></div></div><div class="row gap-12 wrap" style="margin-top:16px"><button class="btn btn-quiet">How to update Windows</button></div></section>'
ov_reconnect = '<aside class="overlay" aria-label="Interviewly assistant"><div class="ov-head"><span class="ov-state"><span class="pulse think"></span>Reconnecting</span><span class="ov-time">23:10</span></div><div class="ov-body"><p class="ov-q"><strong>Your internet dropped.</strong> Trying again every few seconds. Session time is paused and the transcript is safe.</p></div></aside>'
ov_grace = '<aside class="overlay" aria-label="Interviewly assistant"><div class="ov-head"><span class="ov-state"><span class="pulse"></span>Listening</span><span class="privacy maybe">' + icon("clock","i i-sm") + '2 min of hours left</span><span class="ov-time">41:58</span></div><div class="ov-body"><p class="ov-q">When your hours run out, this session keeps going for up to 10 grace minutes. It won\'t stop mid-answer.</p></div></aside>'

states = f"""<main class="board">
<div class="board-h"><div>{BRAND}<h1 class="display-l" style="margin-top:20px">Empty, loading and error states</h1><p class="muted" style="margin-top:6px;max-width:44em">Every error says what happened and what to do next, in the product's voice. Empty screens invite the next action.</p></div><a href="index.html">All mockups</a></div>
<h2 class="title" style="margin-top:12px">Empty</h2>
<div class="st-grid">{frame("History, first use", "Before any session", empty_hist)}{frame("Resumes, first use", "Before upload", empty_res)}</div>
<h2 class="title" style="margin-top:12px">Loading</h2>
<div class="st-grid">{frame("Report being written", "After a session ends", loading_rep)}{frame("Resume being read", "Progress in steps", loading_res)}</div>
<h2 class="title" style="margin-top:12px">Errors</h2>
<div class="st-grid">{frame("System audio blocked", "macOS permission missing", err_perm)}{frame("Renewal failed", "Card declined", err_pay)}{frame("No live hours left", "Session can't start", err_hours)}{frame("Unreadable resume", "Scanned PDF", err_file)}{frame("Can't hide on this PC", "Old Windows version", err_win)}</div>
<h2 class="title" style="margin-top:12px">During a live session</h2>
<div class="states">{frame("Connection lost", "Overlay", ov_reconnect)}{frame("Hours running out", "Overlay", ov_grace)}</div>
</main>"""
page('states.html', 'States', states, desk_css + """
.st-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.st{display:flex;flex-direction:column;gap:10px}
.st figcaption{display:flex;flex-direction:column}
.states .st figcaption b{color:#E4E7F0}.states .st figcaption .muted{color:#A9AFCB}
.states{grid-template-columns:repeat(2,minmax(0,1fr))}
.empty{padding:36px 28px;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.empty p{color:var(--ink-3);max-width:30em}
.empty-ic{width:44px;height:44px;border-radius:10px;background:var(--indigo-wash);color:var(--indigo);display:grid;place-items:center;margin-bottom:6px}
.skel{height:12px;border-radius:6px;background:linear-gradient(90deg,var(--line-soft),#F3F4F8,var(--line-soft));background-size:200% 100%;animation:sk 1.4s linear infinite;margin:12px 0}
@keyframes sk{to{background-position:-200% 0}}
.spinner{width:18px;height:18px;border-radius:50%;border:2.5px solid var(--indigo-wash);border-top-color:var(--indigo);animation:spin .8s linear infinite;flex:none}
.spinner.sm{width:14px;height:14px;border-width:2px}
@keyframes spin{to{transform:rotate(360deg)}}
.steps-list{list-style:none;margin-top:14px;display:flex;flex-direction:column;gap:10px;font-size:14.5px}
.steps-list li{display:flex;gap:10px;align-items:center}.steps-list .ok{color:var(--ink-2)}.steps-list .ok .i{color:var(--leaf)}.steps-list .run{color:var(--ink);font-weight:700}
.err-h{display:flex;gap:14px;align-items:flex-start}.err-h p{color:var(--ink-2);margin-top:4px;font-size:14.5px}
.err-ic{width:40px;height:40px;border-radius:10px;background:var(--madder-wash);color:var(--madder);display:grid;place-items:center;flex:none}
.err-ic.warn{background:var(--marigold-wash);color:#7A5600}
@media(max-width:900px){.st-grid,.states{grid-template-columns:1fr}}
""")

print('built')
