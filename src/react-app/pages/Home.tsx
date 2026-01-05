import { useAuth } from "@getmocha/users-service/react";
import { useNavigate } from "react-router";
import { useEffect } from "react";
import { Zap, Eye, Users, Activity } from "lucide-react";

export default function Home() {
  const { user, isPending, redirectToLogin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isPending && user) {
      console.log("[HOME] Usuário autenticado, redirecionando para dashboard");
      navigate("/dashboard");
    }
  }, [user, isPending, navigate]);

  if (isPending) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900">
        <div className="animate-pulse text-cyan-400 text-xl">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900 text-white">
      <div className="relative overflow-hidden">
        {/* Hero Section */}
        <div className="container mx-auto px-6 py-20">
          <div className="flex flex-col items-center text-center space-y-8">
            <div className="space-y-4">
              <h1 className="text-6xl md:text-7xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 animate-pulse">
                FitVision AI
              </h1>
              <p className="text-xl md:text-2xl text-cyan-300 font-light">
                Revolucione seu treino com IA preditiva
              </p>
            </div>

            <div className="relative w-full max-w-4xl h-96 rounded-3xl overflow-hidden shadow-2xl border border-cyan-400/30">
              <img
                src="https://019b71fe-a171-7b5b-b0c8-0fc388ae6c04.mochausercontent.com/image.png_2544.png"
                alt="Fitness Hero"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-purple-900/80 to-transparent" />
            </div>

            <button
              onClick={redirectToLogin}
              className="group relative px-12 py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-full text-lg font-semibold shadow-lg hover:shadow-cyan-500/50 transition-all duration-300 hover:scale-105"
            >
              <span className="relative z-10">Começar Agora</span>
              <div className="absolute inset-0 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            </button>
          </div>
        </div>

        {/* Features Section */}
        <div className="container mx-auto px-6 py-20">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            <FeatureCard
              icon={<Zap className="w-8 h-8" />}
              title="Treinos IA"
              description="Geração automática de treinos personalizados com base em seus objetivos"
            />
            <FeatureCard
              icon={<Eye className="w-8 h-8" />}
              title="Análise Visual"
              description="Visualize seu corpo futuro com projeções em 3D geradas por IA"
            />
            <FeatureCard
              icon={<Users className="w-8 h-8" />}
              title="Comunidade"
              description="Compartilhe progresso e compete com outros usuários"
            />
            <FeatureCard
              icon={<Activity className="w-8 h-8" />}
              title="SmartWall"
              description="Integração opcional com painel inteligente para métricas avançadas"
            />
          </div>
        </div>

        {/* Workout Types Preview */}
        <div className="container mx-auto px-6 py-20">
          <h2 className="text-4xl font-bold text-center mb-12 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-400">
            Tipos de Treino
          </h2>
          <div className="relative w-full max-w-6xl mx-auto h-96 rounded-3xl overflow-hidden shadow-2xl border border-purple-400/30">
            <img
              src="https://019b71fe-a171-7b5b-b0c8-0fc388ae6c04.mochausercontent.com/image.png_6945.png"
              alt="Workout Types"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-blue-900/80 to-transparent" />
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="group relative p-6 rounded-2xl bg-gradient-to-br from-purple-800/50 to-blue-900/50 border border-cyan-400/20 hover:border-cyan-400/60 transition-all duration-300 hover:scale-105">
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-cyan-500/10 to-purple-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      <div className="relative z-10 space-y-4">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center text-white shadow-lg">
          {icon}
        </div>
        <h3 className="text-xl font-bold text-cyan-300">{title}</h3>
        <p className="text-gray-300 text-sm">{description}</p>
      </div>
    </div>
  );
}
