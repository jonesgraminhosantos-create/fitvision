import { useEffect, useState } from "react";
import { useAuth } from "@getmocha/users-service/react";
import { useNavigate } from "react-router";
import { Zap, LogOut, Dumbbell, Plus, Camera, TrendingUp, Calendar, Award, Crown, Lock } from "lucide-react";

interface Profile {
  id: number;
  name: string;
  age: number;
  gender: string;
  height: number;
  weight: number;
  fitness_level: string;
  goal: string;
  photo_url: string | null;
  has_smartwall: boolean | null | undefined;
}

interface Workout {
  id: number;
  week_number?: number;
  workout_type: string;
  exercises: any[];
  is_completed?: boolean;
  day_of_week: string;
  is_custom?: boolean;
}

interface Evaluation {
  id: number;
  evaluation_photo_url: string | null;
  ai_analysis: string | null;
  evaluation_date: string;
}

interface SubscriptionStatus {
  plan: string;
  status: string;
  isActive: boolean;
  currentPeriodEnd?: string;
}

export default function Dashboard() {
  const { user, logout, isPending } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentWorkouts, setCurrentWorkouts] = useState<{ week: number; workouts: Workout[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [latestEvaluation, setLatestEvaluation] = useState<Evaluation | null>(null);
  const [uploadingEvalPhoto, setUploadingEvalPhoto] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus>({
    plan: 'free',
    status: 'inactive',
    isActive: false,
  });

  useEffect(() => {
    console.log("[DASHBOARD EFFECT] isPending:", isPending, "user:", user?.id);
    
    if (isPending) {
      console.log("[DASHBOARD EFFECT] Aguardando autenticação...");
      return;
    }
    
    if (!user) {
      console.log("[DASHBOARD EFFECT] Usuário não autenticado, redirecionando para home");
      navigate("/");
      return;
    }

    const fetchData = async () => {
      try {
        console.log("[DASHBOARD] === INICIANDO FETCH DE DADOS ===");
        console.log("[DASHBOARD] User ID:", user.id);
        console.log("[DASHBOARD] User email:", user.email);
        
        const profileRes = await fetch("/api/profile");
        console.log("[DASHBOARD] Status da resposta do perfil:", profileRes.status);
        console.log("[DASHBOARD] Headers da resposta:", Object.fromEntries(profileRes.headers.entries()));
        
        if (!profileRes.ok) {
          console.log("[DASHBOARD] ❌ Erro HTTP ao buscar perfil");
          navigate("/onboarding");
          return;
        }
        
        const profileText = await profileRes.text();
        console.log("[DASHBOARD] Resposta raw do perfil:", profileText);
        
        let profileData;
        try {
          profileData = JSON.parse(profileText);
        } catch (e) {
          console.error("[DASHBOARD] ❌ Erro ao fazer parse do JSON:", e);
          navigate("/onboarding");
          return;
        }
        
        console.log("[DASHBOARD] Perfil parseado:", profileData);
        console.log("[DASHBOARD] Tipo do profileData:", typeof profileData);
        console.log("[DASHBOARD] profileData é null?", profileData === null);
        console.log("[DASHBOARD] profileData.id:", profileData?.id);
        
        if (!profileData || profileData === null) {
          console.log("[DASHBOARD] ⚠️ Perfil é null ou undefined, redirecionando para onboarding");
          navigate("/onboarding");
          return;
        }
        
        if (!profileData.id) {
          console.log("[DASHBOARD] ⚠️ Perfil não tem ID, redirecionando para onboarding");
          navigate("/onboarding");
          return;
        }
        
        console.log("[DASHBOARD] ✅ Perfil válido, nome:", profileData.name);
        console.log("[DASHBOARD] Atualizando estado do perfil...");
        setProfile(profileData);
        console.log("[DASHBOARD] Estado do perfil atualizado");

        // Load workouts
        const workoutsRes = await fetch("/api/workouts/current");
        if (workoutsRes.ok) {
          const workoutsData = await workoutsRes.json();
          setCurrentWorkouts(workoutsData);
        }

        // Load evaluation
        const evalRes = await fetch("/api/evaluations/latest");
        if (evalRes.ok) {
          const evalData = await evalRes.json();
          if (evalData && evalData.id) {
            setLatestEvaluation(evalData);
          }
        }

        // Load subscription
        const subRes = await fetch("/api/subscription/status");
        if (subRes.ok) {
          const subData = await subRes.json();
          setSubscriptionStatus(subData);
        }
      } catch (error) {
        console.error("[DASHBOARD] Erro:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user, isPending, navigate]);

  const handleGenerateWorkout = async () => {
    const isPremium = subscriptionStatus?.isActive && subscriptionStatus?.plan === "premium";
    const hasWorkouts = currentWorkouts && currentWorkouts.workouts.length > 0;
    
    if (!isPremium && hasWorkouts) {
      alert("Usuários gratuitos podem gerar treinos apenas uma vez por quinzena. Faça upgrade para Premium!");
      navigate("/pricing");
      return;
    }

    setGenerating(true);
    try {
      await fetch("/api/workouts/generate", { method: "POST" });
      const workoutsRes = await fetch("/api/workouts/current");
      const workoutsData = await workoutsRes.json();
      setCurrentWorkouts(workoutsData);
    } catch (error) {
      console.error("Erro ao gerar treino:", error);
      alert("Erro ao gerar treino. Tente novamente.");
    } finally {
      setGenerating(false);
    }
  };

  const handleEvaluationPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const isPremium = subscriptionStatus?.isActive && subscriptionStatus?.plan === "premium";
    if (!isPremium) {
      alert("Análise de fotos com IA é exclusiva para assinantes Premium!");
      navigate("/pricing");
      return;
    }

    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingEvalPhoto(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);

      const response = await fetch("/api/evaluations/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setLatestEvaluation(data.evaluation);
      alert("Foto enviada e analisada com sucesso!");
    } catch (error) {
      console.error("Erro ao enviar foto:", error);
      alert("Erro ao enviar foto. Tente novamente.");
    } finally {
      setUploadingEvalPhoto(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  if (loading || isPending) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <div className="animate-pulse text-cyan-400 text-xl flex items-center gap-3">
          <Dumbbell className="w-6 h-6 animate-bounce" />
          Carregando...
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white p-6">
        <Dumbbell className="w-16 h-16 text-cyan-400 mb-4 animate-bounce" />
        <h2 className="text-2xl font-bold text-cyan-400 mb-4">Configurando perfil...</h2>
        <button
          onClick={() => navigate("/onboarding")}
          className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform"
        >
          Criar Perfil
        </button>
      </div>
    );
  }

  const isPremium = subscriptionStatus?.isActive && subscriptionStatus?.plan === "premium";
  const hasWorkouts = Boolean(currentWorkouts && currentWorkouts.workouts && currentWorkouts.workouts.length > 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      {/* Header */}
      <div className="border-b border-cyan-400/10 bg-black/20 backdrop-blur-xl sticky top-0 z-40">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-purple-600 flex items-center justify-center">
              <Dumbbell className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400">
              FitVision AI
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {!isPremium && (
              <button
                onClick={() => navigate("/pricing")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-orange-600 hover:from-yellow-400 hover:to-orange-500 transition-all shadow-lg hover:scale-105 animate-pulse"
              >
                <Crown className="w-4 h-4" />
                <span className="hidden sm:inline font-semibold">Premium</span>
              </button>
            )}
            
            {isPremium && (
              <div className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600/30 to-pink-600/30 border border-purple-400/50">
                <Crown className="w-4 h-4 text-yellow-400" />
                <span className="hidden sm:inline font-semibold text-purple-200">Premium</span>
              </div>
            )}

            <button
              onClick={() => navigate("/custom-workouts")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 transition-all shadow-lg hover:scale-105"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline font-semibold">Criar Treino</span>
            </button>
            
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/50 border border-cyan-400/20 hover:border-cyan-400/40 hover:bg-slate-700/50 transition-all"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline font-semibold">Sair</span>
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-12">
        {/* Welcome */}
        <div className="mb-12 text-center">
          <h2 className="text-5xl font-bold mb-3 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400">
            Olá, {profile.name}!
          </h2>
          <p className="text-cyan-300 text-xl">
            Vamos conquistar seus objetivos juntos 💪
          </p>
        </div>

        {/* Evaluation Section */}
        <div className="bg-gradient-to-br from-slate-800/40 to-purple-900/40 rounded-3xl p-8 border border-cyan-400/10 shadow-2xl mb-12 backdrop-blur-sm relative overflow-hidden">
          {!isPremium && (
            <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm z-30 rounded-3xl flex items-center justify-center">
              <div className="text-center p-8">
                <Lock className="w-16 h-16 mx-auto mb-4 text-yellow-400" />
                <h3 className="text-2xl font-bold mb-2 text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500">
                  Recurso Premium
                </h3>
                <p className="text-gray-300 mb-6">
                  Desbloqueie análise de fotos com IA
                </p>
                <button
                  onClick={() => navigate("/pricing")}
                  className="px-8 py-3 bg-gradient-to-r from-yellow-500 to-orange-600 rounded-xl font-bold hover:from-yellow-400 hover:to-orange-500 transition-all shadow-lg hover:scale-105 inline-flex items-center gap-2"
                >
                  <Crown className="w-5 h-5" />
                  Fazer Upgrade
                </button>
              </div>
            </div>
          )}
          
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-8">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center shadow-lg">
                <Camera className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
                  Avaliação Física
                </h3>
                <p className="text-gray-400 mt-1">
                  A IA analisa sua foto para gerar treinos personalizados
                </p>
              </div>
            </div>

            {latestEvaluation?.ai_analysis && (
              <div className="bg-slate-900/50 rounded-2xl p-6 border border-purple-400/20 mb-4">
                <h4 className="text-xl font-bold text-purple-300 mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Análise da IA
                </h4>
                <div className="bg-gradient-to-br from-purple-900/30 to-pink-900/30 rounded-xl p-6 border border-purple-400/20">
                  <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-line">
                    {latestEvaluation.ai_analysis}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-400 mt-4">
                  <Calendar className="w-4 h-4" />
                  Avaliação: {new Date(latestEvaluation.evaluation_date).toLocaleDateString('pt-BR')}
                </div>
              </div>
            )}

            <div className="bg-slate-900/50 rounded-2xl p-6 border border-cyan-400/20">
              <h4 className="text-xl font-bold text-cyan-300 mb-4 flex items-center gap-2">
                <Award className="w-5 h-5" />
                Foto da Avaliação
              </h4>
              
              <div className="max-w-md mx-auto">
                <label className="block">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEvaluationPhotoUpload}
                    className="hidden"
                    disabled={uploadingEvalPhoto}
                  />
                  <div className="w-full py-3 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-bold hover:from-cyan-400 hover:to-purple-500 transition-all cursor-pointer text-center shadow-lg hover:scale-105">
                    {uploadingEvalPhoto ? "Enviando..." : "📷 Enviar Foto"}
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Workouts */}
        <div className="bg-gradient-to-br from-slate-800/40 to-purple-900/40 rounded-3xl p-8 border border-cyan-400/10 shadow-2xl backdrop-blur-sm">
          <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
            <h3 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
              Treinos Quinzenais
            </h3>
            <button
              onClick={handleGenerateWorkout}
              disabled={generating || (!isPremium && hasWorkouts)}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:from-cyan-400 hover:to-purple-500 transition-all disabled:opacity-50 shadow-lg hover:scale-105"
            >
              {!isPremium && hasWorkouts && <Lock className="w-5 h-5" />}
              <Zap className="w-5 h-5" />
              {generating ? "Gerando..." : hasWorkouts ? "🔄 Novos Treinos" : "✨ Gerar Treinos"}
            </button>
          </div>

          {!isPremium && hasWorkouts && (
            <div className="mb-6 p-4 bg-yellow-600/20 border border-yellow-500/50 rounded-xl">
              <p className="text-yellow-200 text-sm text-center">
                <Lock className="w-4 h-4 inline mr-2" />
                Usuários gratuitos geram treinos uma vez por quinzena. Faça upgrade para Premium!
              </p>
            </div>
          )}

          {hasWorkouts && currentWorkouts ? (
            <div className="grid gap-4">
              {currentWorkouts.workouts.map((workout: Workout) => (
                <div
                  key={workout.id}
                  className="bg-gradient-to-br from-slate-900/50 to-purple-900/50 rounded-2xl p-6 border border-cyan-400/20 hover:border-cyan-400/40 transition-all group"
                >
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <Dumbbell className="w-7 h-7" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="px-3 py-1 bg-purple-600/40 rounded-full text-xs font-semibold text-purple-200 border border-purple-400/30">
                          {workout.day_of_week}
                        </span>
                      </div>
                      <h4 className="text-xl font-bold text-cyan-300">{workout.workout_type}</h4>
                      <p className="text-sm text-gray-400">{workout.exercises.length} exercícios</p>
                    </div>
                  </div>
                  
                  <button
                    onClick={() => navigate("/workout", { state: { workout } })}
                    className="w-full py-2.5 px-4 rounded-xl font-semibold bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 shadow-lg hover:scale-105 transition-all"
                  >
                    Ver Detalhes →
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16">
              <div className="w-24 h-24 mx-auto mb-6 rounded-3xl bg-gradient-to-br from-cyan-500/20 to-purple-600/20 flex items-center justify-center">
                <Dumbbell className="w-12 h-12 text-cyan-400/50" />
              </div>
              <h4 className="text-2xl font-bold text-gray-300 mb-3">Nenhum treino gerado</h4>
              <p className="text-gray-400 mb-8">Gere seus treinos personalizados com IA</p>
              <button
                onClick={handleGenerateWorkout}
                disabled={generating}
                className="px-10 py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-bold text-lg hover:from-cyan-400 hover:to-purple-500 transition-all disabled:opacity-50 inline-flex items-center gap-3 shadow-2xl hover:scale-105"
              >
                <Zap className="w-6 h-6" />
                {generating ? "Gerando..." : "✨ Gerar Treinos"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
