"use client";

import { useSyncExternalStore } from "react";

export type LoginLocale = "en" | "zh-Hans" | "zh-Hant" | "ja" | "ko" | "de";

export interface LoginCopy {
  welcomeTitle: string;
  welcomeSub: string;
  emailLabel: string;
  emailPlaceholder: string;
  rememberEmail: string;
  rememberEmailHint: string;
  continueWithEmail: string;
  sendingCode: string;
  orContinueWith: string;
  signInWithPassword: string;
  signInWithPasskey: string;
  waitingForPasskey: string;
  signInWithPhone: string;
  checkEmailTitle: string;
  checkEmailPrefix: string;
  changeEmail: string;
  loginCodeLabel: string;
  otpHint: string;
  signIn: string;
  signingIn: string;
  tryAgain: string;
  legalPrefix: string;
  termsLabel: string;
  legalMid: string;
  privacyLabel: string;
  legalSuffix: string;
}

const LOGIN_COPY: Record<LoginLocale, LoginCopy> = {
  en: {
    welcomeTitle: "Welcome to xMatrix",
    welcomeSub: "Sign in or create your account. New accounts start free.",
    emailLabel: "Email address",
    emailPlaceholder: "you@company.com",
    rememberEmail: "Remember email on this device",
    rememberEmailHint: "Anyone using this app or browser profile will see your email after you sign out.",
    continueWithEmail: "Continue with email",
    sendingCode: "Sending code…",
    orContinueWith: "or continue with",
    signInWithPassword: "Sign in with password",
    signInWithPasskey: "Sign in with a passkey",
    waitingForPasskey: "Waiting for your passkey…",
    signInWithPhone: "Sign in with your phone",
    checkEmailTitle: "Check your email",
    checkEmailPrefix: "Enter the 6-digit code we sent to ",
    changeEmail: "Change",
    loginCodeLabel: "Login code",
    otpHint: "The code works for 5 minutes. Not there? Check spam.",
    signIn: "Sign in",
    signingIn: "Signing in…",
    tryAgain: "Try again",
    legalPrefix: "By continuing, you agree to the xMatrix ",
    termsLabel: "Terms of Service",
    legalMid: " and acknowledge the ",
    privacyLabel: "Privacy Policy",
    legalSuffix: ".",
  },
  "zh-Hans": {
    welcomeTitle: "欢迎使用 xMatrix",
    welcomeSub: "登录或创建账号，新账号可免费开始使用。",
    emailLabel: "电子邮箱",
    emailPlaceholder: "you@company.com",
    rememberEmail: "在此设备上记住邮箱",
    rememberEmailHint: "退出登录后，使用此应用或浏览器配置的人将能看到该邮箱。",
    continueWithEmail: "通过邮箱继续",
    sendingCode: "正在发送验证码…",
    orContinueWith: "或使用以下方式继续",
    signInWithPassword: "使用密码登录",
    signInWithPasskey: "使用通行密钥登录",
    waitingForPasskey: "正在等待通行密钥…",
    signInWithPhone: "用手机扫码登录",
    checkEmailTitle: "请查收邮件",
    checkEmailPrefix: "请输入发送至 ",
    changeEmail: "更换邮箱",
    loginCodeLabel: "登录验证码",
    otpHint: "验证码 5 分钟内有效。没收到？请检查垃圾邮件箱。",
    signIn: "登录",
    signingIn: "正在登录…",
    tryAgain: "重试",
    legalPrefix: "继续即表示你同意 xMatrix 的 ",
    termsLabel: "服务条款",
    legalMid: " 并知晓 ",
    privacyLabel: "隐私政策",
    legalSuffix: "。",
  },
  "zh-Hant": {
    welcomeTitle: "歡迎使用 xMatrix",
    welcomeSub: "登入或建立帳號，新帳號可免費開始使用。",
    emailLabel: "電子郵件",
    emailPlaceholder: "you@company.com",
    rememberEmail: "在此裝置上記住電子郵件",
    rememberEmailHint: "登出後，使用此應用程式或瀏覽器設定檔的人將能看到該信箱。",
    continueWithEmail: "透過電子郵件繼續",
    sendingCode: "正在發送驗證碼…",
    orContinueWith: "或使用以下方式繼續",
    signInWithPassword: "使用密碼登入",
    signInWithPasskey: "使用通行密鑰登入",
    waitingForPasskey: "正在等待通行密鑰…",
    signInWithPhone: "用手機掃碼登入",
    checkEmailTitle: "請查收信件",
    checkEmailPrefix: "請輸入發送至 ",
    changeEmail: "更換信箱",
    loginCodeLabel: "登入驗證碼",
    otpHint: "驗證碼 5 分鐘內有效。沒收到？請檢查垃圾郵件匣。",
    signIn: "登入",
    signingIn: "正在登入…",
    tryAgain: "重試",
    legalPrefix: "繼續即表示你同意 xMatrix 的 ",
    termsLabel: "服務條款",
    legalMid: " 並知悉 ",
    privacyLabel: "隱私權政策",
    legalSuffix: "。",
  },
  ja: {
    welcomeTitle: "xMatrix へようこそ",
    welcomeSub: "ログインまたはアカウント作成。新規登録は無料で始められます。",
    emailLabel: "メールアドレス",
    emailPlaceholder: "you@company.com",
    rememberEmail: "この端末にメールアドレスを記憶する",
    rememberEmailHint: "ログアウト後もこのアプリまたはブラウザの利用者に表示されます。",
    continueWithEmail: "メールで続ける",
    sendingCode: "コードを送信中…",
    orContinueWith: "または他の方法で続ける",
    signInWithPassword: "パスワードでログイン",
    signInWithPasskey: "パスキーでログイン",
    waitingForPasskey: "パスキーを待機中…",
    signInWithPhone: "スマホでログイン",
    checkEmailTitle: "メールを確認してください",
    checkEmailPrefix: "送信した6桁のコードを入力してください：",
    changeEmail: "変更",
    loginCodeLabel: "ログインコード",
    otpHint: "コードは5分間有効です。届かない場合は迷惑メールを確認してください。",
    signIn: "ログイン",
    signingIn: "ログイン中…",
    tryAgain: "再試行",
    legalPrefix: "続行することで、xMatrix の ",
    termsLabel: "利用規約",
    legalMid: " に同意し、",
    privacyLabel: "プライバシーポリシー",
    legalSuffix: " を確認したものとみなされます。",
  },
  ko: {
    welcomeTitle: "xMatrix에 오신 것을 환영합니다",
    welcomeSub: "로그인하거나 새 계정을 만드세요. 무료로 시작할 수 있습니다.",
    emailLabel: "이메일 주소",
    emailPlaceholder: "you@company.com",
    rememberEmail: "이 기기에 이메일 기억하기",
    rememberEmailHint: "로그아웃 후에도 이 앱이나 브라우저 사용자에게 이메일이 표시됩니다.",
    continueWithEmail: "이메일로 계속하기",
    sendingCode: "코드 전송 중…",
    orContinueWith: "또는 다른 방법으로 계속",
    signInWithPassword: "비밀번호로 로그인",
    signInWithPasskey: "패스키로 로그인",
    waitingForPasskey: "패스키 대기 중…",
    signInWithPhone: "휴대폰으로 로그인",
    checkEmailTitle: "이메일을 확인해 주세요",
    checkEmailPrefix: "다음 주소로 보낸 6자리 코드를 입력하세요: ",
    changeEmail: "변경",
    loginCodeLabel: "로그인 코드",
    otpHint: "코드는 5분 동안 유효합니다. 보이지 않으면 스팸함을 확인해 주세요.",
    signIn: "로그인",
    signingIn: "로그인 중…",
    tryAgain: "다시 시도",
    legalPrefix: "계속 진행하면 xMatrix ",
    termsLabel: "이용약관",
    legalMid: "에 동의하고 ",
    privacyLabel: "개인정보처리방침",
    legalSuffix: "을 확인한 것으로 간주됩니다.",
  },
  de: {
    welcomeTitle: "Willkommen bei xMatrix",
    welcomeSub: "Melde dich an oder erstelle ein Konto. Neue Konten starten kostenlos.",
    emailLabel: "E-Mail-Adresse",
    emailPlaceholder: "you@company.com",
    rememberEmail: "E-Mail auf diesem Gerät merken",
    rememberEmailHint: "Andere Nutzer dieses Profils können deine E-Mail nach dem Abmelden sehen.",
    continueWithEmail: "Mit E-Mail fortfahren",
    sendingCode: "Code wird gesendet…",
    orContinueWith: "oder fortfahren mit",
    signInWithPassword: "Mit Passwort anmelden",
    signInWithPasskey: "Mit Passkey anmelden",
    waitingForPasskey: "Warte auf Passkey…",
    signInWithPhone: "Mit dem Smartphone anmelden",
    checkEmailTitle: "Prüfe dein Postfach",
    checkEmailPrefix: "Gib den 6-stelligen Code ein, den wir gesendet haben an ",
    changeEmail: "Ändern",
    loginCodeLabel: "Anmeldecode",
    otpHint: "Der Code gilt 5 Minuten. Nichts erhalten? Prüfe den Spam-Ordner.",
    signIn: "Anmelden",
    signingIn: "Anmeldung…",
    tryAgain: "Erneut versuchen",
    legalPrefix: "Indem du fortfährst, stimmst du den xMatrix ",
    termsLabel: "Nutzungsbedingungen",
    legalMid: " zu und erkennst die ",
    privacyLabel: "Datenschutzrichtlinie",
    legalSuffix: " an.",
  },
};

export function resolveLoginLocale(language: string | null | undefined): LoginLocale {
  const tag = (language ?? "").trim().toLowerCase();
  if (!tag) return "en";
  if (tag.startsWith("zh")) {
    if (tag.includes("hant") || tag.includes("-tw") || tag.includes("-hk") || tag.includes("-mo")) {
      return "zh-Hant";
    }
    return "zh-Hans";
  }
  if (tag.startsWith("ja")) return "ja";
  if (tag.startsWith("ko")) return "ko";
  if (tag.startsWith("de")) return "de";
  return "en";
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
}

function browserLanguage(): string {
  return navigator.languages?.[0] ?? navigator.language ?? "";
}

export function useLoginCopy(): LoginCopy {
  const lang = useSyncExternalStore(subscribe, browserLanguage, () => "");
  return LOGIN_COPY[resolveLoginLocale(lang)];
}
