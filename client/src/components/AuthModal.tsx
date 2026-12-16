import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { ApiError, api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

const SECURITY_QUESTIONS = [
  'Qual o nome do seu primeiro animal de estimação?',
  'Em qual cidade você nasceu?',
  'Qual foi o primeiro jogo que você zerou?',
  'Qual o nome da sua escola de infância?',
  'Qual é o seu personagem de fantasia favorito?',
] as const;

export function AuthModal() {
  const authModalOpen = useAuthStore((s) => s.authModalOpen);
  const authModalView = useAuthStore((s) => s.authModalView);
  const postAuthIntent = useAuthStore((s) => s.postAuthIntent);
  const prefillUsername = useAuthStore((s) => s.prefillUsername);
  const closeAuthModal = useAuthStore((s) => s.closeAuthModal);
  const setAuthModalView = useAuthStore((s) => s.setAuthModalView);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);

  const goToPartySetup = useBattleStore((s) => s.goToPartySetup);

  // Login state
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [legacyAccountDetected, setLegacyAccountDetected] = useState(false);

  // Register state
  const [regUser, setRegUser] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regPassConfirm, setRegPassConfirm] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regQuestion, setRegQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [regAnswer, setRegAnswer] = useState('');

  // Post-register / post-reset recovery key confirmation screen
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState<string | null>(
    null
  );
  const [recoveryKeyContext, setRecoveryKeyContext] = useState<
    'register' | 'reset'
  >('register');
  const [legacyClaimedNotice, setLegacyClaimedNotice] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [savedKeyConfirmed, setSavedKeyConfirmed] = useState(false);

  // Password recovery 2-step state
  const [recStep, setRecStep] = useState<1 | 2>(1);
  const [recUser, setRecUser] = useState('');
  const [recQuestion, setRecQuestion] = useState<string | null>(null);
  const [recMethod, setRecMethod] = useState<'question' | 'key'>('question');
  const [recProof, setRecProof] = useState('');
  const [recNewPass, setRecNewPass] = useState('');
  const [recNewPassConfirm, setRecNewPassConfirm] = useState('');
  const [showRecPass, setShowRecPass] = useState(false);

  // Shared UI state
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    setError(null);
    setBusy(false);
    setLegacyAccountDetected(false);
    setIssuedRecoveryKey(null);
    setSavedKeyConfirmed(false);
    setCopiedKey(false);
    setRecStep(1);
    setRecQuestion(null);
    setRecProof('');
    setRecNewPass('');
    setRecNewPassConfirm('');

    if (prefillUsername) {
      setLoginUser(prefillUsername);
      setRegUser(prefillUsername);
      setRecUser(prefillUsername);
    }
  }, [authModalOpen, prefillUsername]);

  if (!authModalOpen) return null;

  const switchView = (next: 'login' | 'register' | 'recovery') => {
    sound.playClick();
    setError(null);
    setLegacyAccountDetected(false);
    setRecStep(1);
    setAuthModalView(next);
  };

  const handleCopyKey = async () => {
    if (!issuedRecoveryKey) return;
    sound.playClick();
    try {
      await navigator.clipboard.writeText(issuedRecoveryKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2200);
    } catch {
      setCopiedKey(true);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLegacyAccountDetected(false);

    if (!loginUser.trim() || !loginPass) {
      setError('Preencha usuário e senha para entrar.');
      return;
    }

    setBusy(true);
    try {
      const { activeRunSummary } = await login({
        username: loginUser.trim(),
        password: loginPass,
      });
      sound.playVictory();
      const intent = postAuthIntent;
      closeAuthModal();
      if (intent === 'create_room') {
        void useMultiplayerStore.getState().createRoom();
      } else if (intent === 'join_room') {
        const code = useMultiplayerStore.getState().pendingJoinCode;
        if (code) {
          void useMultiplayerStore.getState().joinRoom(code);
        }
      } else if (intent === 'setup' || (intent === 'play' && !activeRunSummary)) {
        useMultiplayerStore.getState().resetToSolo();
        goToPartySetup();
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LEGACY_ACCOUNT_NEEDS_PASSWORD') {
        setLegacyAccountDetected(true);
        setError(err.message);
      } else {
        setError(
          err instanceof Error ? err.message : 'Não foi possível fazer login.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = regUser.trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(trimmedUser)) {
      setError(
        'O usuário deve ter de 3 a 20 caracteres (apenas letras, números e _).'
      );
      return;
    }
    if (regPass.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (regPass !== regPassConfirm) {
      setError('As senhas digitadas não coincidem.');
      return;
    }
    if (!regAnswer.trim()) {
      setError('Digite uma resposta para a pergunta de segurança.');
      return;
    }

    setBusy(true);
    try {
      const res = await register({
        username: trimmedUser,
        email: regEmail.trim() || undefined,
        password: regPass,
        securityQuestion: regQuestion,
        securityAnswer: regAnswer.trim(),
      });
      sound.playLevelUp();
      setIssuedRecoveryKey(res.recoveryKey);
      setRecoveryKeyContext('register');
      setLegacyClaimedNotice(Boolean(res.legacyClaimed));
      setSavedKeyConfirmed(false);
      setCopiedKey(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível criar a conta.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleContinueAfterKey = () => {
    if (!savedKeyConfirmed) return;
    sound.playClick();
    if (recoveryKeyContext === 'reset') {
      const targetUser = recUser.trim();
      setIssuedRecoveryKey(null);
      setLoginUser(targetUser);
      setLoginPass('');
      setAuthModalView('login');
      return;
    }

    const intent = postAuthIntent;
    const hasRun = Boolean(useAuthStore.getState().activeRunSummary);
    setIssuedRecoveryKey(null);
    closeAuthModal();
    if (intent === 'create_room') {
      void useMultiplayerStore.getState().createRoom();
    } else if (intent === 'join_room') {
      const code = useMultiplayerStore.getState().pendingJoinCode;
      if (code) {
        void useMultiplayerStore.getState().joinRoom(code);
      }
    } else if (intent === 'setup' || (intent === 'play' && !hasRun)) {
      useMultiplayerStore.getState().resetToSolo();
      goToPartySetup();
    }
  };

  const handleRecoveryLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = recUser.trim();
    if (!trimmed) {
      setError('Informe o nome de usuário da conta.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.authRecoveryLookup(trimmed);
      if (!res.exists) {
        setError(
          'Nenhuma conta protegida encontrada com esse nome de usuário.'
        );
        return;
      }
      sound.playClick();
      setRecQuestion(res.securityQuestion);
      setRecMethod(res.securityQuestion ? 'question' : 'key');
      setRecStep(2);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao localizar a conta.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!recProof.trim()) {
      setError(
        recMethod === 'question'
          ? 'Digite a resposta da sua pergunta secreta.'
          : 'Digite sua chave de recuperação (KAZ-XXXX-XXXX).'
      );
      return;
    }
    if (recNewPass.length < 6) {
      setError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (recNewPass !== recNewPassConfirm) {
      setError('A confirmação de senha não coincide.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.authRecoveryReset({
        username: recUser.trim(),
        method: recMethod,
        proof: recProof.trim(),
        newPassword: recNewPass,
      });
      sound.playLevelUp();
      setIssuedRecoveryKey(res.recoveryKey);
      setRecoveryKeyContext('reset');
      setLegacyClaimedNotice(false);
      setSavedKeyConfirmed(false);
      setCopiedKey(false);
    } catch (err) {
      if (err instanceof ApiError && err.remainingAttempts !== undefined) {
        setError(
          `${err.message} (${err.remainingAttempts} ${
            err.remainingAttempts === 1
              ? 'tentativa restante'
              : 'tentativas restantes'
          })`
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível redefinir a senha.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 py-6 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-md my-auto overflow-hidden rounded-2xl border border-emerald-400/25 bg-slate-950/92 shadow-2xl shadow-emerald-950/60 backdrop-blur-xl">
        {/* Decorative top glow */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-emerald-500/15 via-amber-500/5 to-transparent" />

        {/* Header */}
        <div className="relative flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              {issuedRecoveryKey ? (
                <KeyRound className="h-5 w-5 text-amber-300" />
              ) : authModalView === 'register' ? (
                <UserPlus className="h-5 w-5" />
              ) : authModalView === 'recovery' ? (
                <ShieldCheck className="h-5 w-5 text-amber-300" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-100">
                {issuedRecoveryKey
                  ? 'Salve sua Chave de Recuperação'
                  : authModalView === 'register'
                  ? 'Criar Conta de Aventureiro'
                  : authModalView === 'recovery'
                  ? 'Recuperar Acesso'
                  : 'Entrar em KazAdventures'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {issuedRecoveryKey
                  ? 'Exibida apenas uma vez — guarde em local seguro'
                  : 'Suas jornadas e heróis ficam salvos na nuvem'}
              </p>
            </div>
          </div>

          {!issuedRecoveryKey && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                closeAuthModal();
              }}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* =============================================================== */}
        {/* POST-REGISTRATION / POST-RESET RECOVERY KEY SCREEN              */}
        {/* =============================================================== */}
        {issuedRecoveryKey ? (
          <div className="relative space-y-4 p-6">
            {legacyClaimedNotice && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-200">
                <strong className="text-emerald-300">Conta antiga vinculada!</strong>{' '}
                Suas jornadas anteriores foram preservadas com segurança.
              </div>
            )}

            <div className="rounded-xl border border-amber-400/45 bg-amber-950/35 p-4 text-center">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                <AlertTriangle className="h-3.5 w-3.5" />
                {recoveryKeyContext === 'reset'
                  ? 'Nova Chave de Recuperação Gerada'
                  : 'Sua Chave de Recuperação Única'}
              </div>
              <div className="my-2 rounded-xl border border-amber-300/50 bg-slate-950/90 px-4 py-3 font-mono text-xl font-black tracking-[0.18em] text-amber-200 select-all shadow-inner">
                {issuedRecoveryKey}
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed mt-2">
                Use esta chave caso esqueça sua senha. Por segurança, ela{' '}
                <strong className="text-amber-200">não poderá ser exibida novamente</strong>.
              </p>

              <button
                type="button"
                onClick={() => void handleCopyKey()}
                className={`mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition ${
                  copiedKey
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                }`}
              >
                {copiedKey ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Chave Copiada!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copiar Chave
                  </>
                )}
              </button>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-slate-900/70 p-3 cursor-pointer hover:border-emerald-400/40 transition">
              <input
                type="checkbox"
                checked={savedKeyConfirmed}
                onChange={(e) => setSavedKeyConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 accent-emerald-500"
              />
              <span className="text-xs text-slate-200 leading-snug">
                Já salvei minha chave{' '}
                <strong className="font-mono text-amber-200">
                  {issuedRecoveryKey}
                </strong>{' '}
                em um local seguro.
              </span>
            </label>

            <button
              type="button"
              disabled={!savedKeyConfirmed}
              onClick={handleContinueAfterKey}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-teal-300 transition disabled:opacity-35 disabled:cursor-not-allowed"
            >
              {recoveryKeyContext === 'reset'
                ? 'Voltar para Entrar'
                : 'Continuar para o Jogo'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="relative p-6">
            {/* Mode switcher tabs (Login / Register) */}
            {authModalView !== 'recovery' && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 p-1 mb-5">
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    authModalView === 'login'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    authModalView === 'register'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Criar Conta
                </button>
              </div>
            )}

            {/* Error Alert */}
            {error && (
              <div className="mb-4 rounded-xl border border-rose-500/45 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                <p>{error}</p>
                {legacyAccountDetected && (
                  <button
                    type="button"
                    onClick={() => {
                      setRegUser(loginUser.trim());
                      switchView('register');
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-300 transition"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Definir Senha e Manter Jornadas
                  </button>
                )}
              </div>
            )}

            {/* =========================================================== */}
            {/* VIEW 1: LOGIN                                               */}
            {/* =========================================================== */}
            {authModalView === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Usuário
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      autoComplete="username"
                      placeholder="Seu nome de aventureiro"
                      className="w-full rounded-xl border border-white/12 bg-slate-900/90 pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRecUser(loginUser.trim());
                        switchView('recovery');
                      }}
                      className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 transition"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/12 bg-slate-900/90 pl-9 pr-10 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    >
                      {showLoginPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-400 transition disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Entrando...
                    </>
                  ) : (
                    <>
                      Entrar na Conta <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* =========================================================== */}
            {/* VIEW 2: REGISTER                                            */}
            {/* =========================================================== */}
            {authModalView === 'register' && (
              <form
                onSubmit={(e) => void handleRegisterSubmit(e)}
                className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-1"
              >
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Usuário *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={regUser}
                      onChange={(e) => setRegUser(e.target.value)}
                      maxLength={20}
                      placeholder="Ex: Kaz_Heroi (3-20 caracteres)"
                      className="w-full rounded-xl border border-white/12 bg-slate-900/90 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    E-mail{' '}
                    <span className="text-slate-500 font-normal">(opcional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      className="w-full rounded-xl border border-white/12 bg-slate-900/90 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Senha *
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        value={regPass}
                        onChange={(e) => setRegPass(e.target.value)}
                        placeholder="Mín. 6 chars"
                        className="w-full rounded-xl border border-white/12 bg-slate-900/90 px-3 pr-9 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {showRegPass ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Confirmar Senha *
                    </label>
                    <input
                      type={showRegPass ? 'text' : 'password'}
                      value={regPassConfirm}
                      onChange={(e) => setRegPassConfirm(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full rounded-xl border border-white/12 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-400/20 bg-emerald-950/20 p-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                    <HelpCircle className="h-3.5 w-3.5" />
                    Recuperação de Conta
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Pergunta de Segurança *
                    </label>
                    <select
                      value={regQuestion}
                      onChange={(e) => setRegQuestion(e.target.value)}
                      className="w-full rounded-lg border border-white/12 bg-slate-950/90 px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                    >
                      {SECURITY_QUESTIONS.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Resposta Secreta *
                    </label>
                    <input
                      type="text"
                      value={regAnswer}
                      onChange={(e) => setRegAnswer(e.target.value)}
                      placeholder="Sua resposta (não diferencia maiúsculas)"
                      className="w-full rounded-lg border border-white/12 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-teal-300 transition disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Criando conta...
                    </>
                  ) : (
                    <>
                      Criar Conta e Gerar Chave <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* =========================================================== */}
            {/* VIEW 3: PASSWORD RECOVERY (2 STEPS)                         */}
            {/* =========================================================== */}
            {authModalView === 'recovery' && (
              <div>
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-300 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Entrar
                </button>

                {recStep === 1 ? (
                  <form
                    onSubmit={(e) => void handleRecoveryLookup(e)}
                    className="space-y-4"
                  >
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong>Passo 1 de 2:</strong> informe o nome de usuário da
                      sua conta para carregar sua pergunta de segurança ou usar sua
                      chave de recuperação.
                    </p>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Nome de Usuário
                      </label>
                      <input
                        type="text"
                        value={recUser}
                        onChange={(e) => setRecUser(e.target.value)}
                        placeholder="Digite seu username"
                        className="w-full rounded-xl border border-white/12 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:from-amber-400 hover:to-orange-400 transition disabled:opacity-50"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Buscando...
                        </>
                      ) : (
                        <>
                          Continuar <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={(e) => void handleRecoveryReset(e)}
                    className="space-y-3.5"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>
                        Conta: <strong className="text-emerald-300">@{recUser}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setRecStep(1);
                        }}
                        className="text-[11px] text-amber-300 hover:underline"
                      >
                        Trocar usuário
                      </button>
                    </div>

                    {/* Toggle Question vs Recovery Key */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setRecProof('');
                          setRecMethod('question');
                        }}
                        className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                          recMethod === 'question'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Pergunta Secreta
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setRecProof('');
                          setRecMethod('key');
                        }}
                        className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                          recMethod === 'key'
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Chave de Recuperação
                      </button>
                    </div>

                    {recMethod === 'question' ? (
                      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                          Pergunta Secreta
                        </div>
                        <p className="text-xs font-medium text-slate-100 mb-2">
                          {recQuestion ?? 'Pergunta não cadastrada.'}
                        </p>
                        <input
                          type="text"
                          value={recProof}
                          onChange={(e) => setRecProof(e.target.value)}
                          placeholder="Digite sua resposta secreta"
                          className="w-full rounded-lg border border-white/12 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                          Chave de Recuperação
                        </div>
                        <input
                          type="text"
                          value={recProof}
                          onChange={(e) => setRecProof(e.target.value.toUpperCase())}
                          placeholder="KAZ-XXXX-XXXX"
                          className="w-full rounded-lg border border-white/12 bg-slate-950/90 px-3 py-2 font-mono text-xs tracking-wider text-amber-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Nova Senha
                        </label>
                        <div className="relative">
                          <input
                            type={showRecPass ? 'text' : 'password'}
                            value={recNewPass}
                            onChange={(e) => setRecNewPass(e.target.value)}
                            placeholder="Mín. 6 chars"
                            className="w-full rounded-xl border border-white/12 bg-slate-900/90 px-3 pr-8 py-2 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRecPass((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                          >
                            {showRecPass ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Confirmar Nova Senha
                        </label>
                        <input
                          type={showRecPass ? 'text' : 'password'}
                          value={recNewPassConfirm}
                          onChange={(e) => setRecNewPassConfirm(e.target.value)}
                          placeholder="Repita a senha"
                          className="w-full rounded-xl border border-white/12 bg-slate-900/90 px-3 py-2 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:from-emerald-400 hover:to-teal-300 transition disabled:opacity-50"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Redefinindo...
                        </>
                      ) : (
                        <>
                          Redefinir Senha <Check className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AuthModal;
