import { TrendingUp, Calendar, Target, Zap, Dumbbell, Camera } from "lucide-react";

interface DashboardStatsProps {
  profile: any;
  weeksPassed: number;
  estimatedWeeks: number;
  totalWorkouts: number;
}

export default function DashboardStats({ profile, weeksPassed, estimatedWeeks, totalWorkouts }: DashboardStatsProps) {
  const progress = Math.min((weeksPassed / estimatedWeeks) * 100, 100);

  const goalLabels: Record<string, string> = {
    definition: "Definição Muscular",
    muscle_gain: "Ganho de Massa",
    weight_loss: "Emagrecimento",
  };

  const levelLabels: Record<string, string> = {
    beginner: "Iniciante",
    intermediate: "Intermediário",
    advanced: "Avançado",
  };

  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
      <StatCard
        icon={<Target className="w-8 h-8" />}
        label="Objetivo"
        value={goalLabels[profile.goal]}
        gradient="from-cyan-500 to-blue-600"
      />
      <StatCard
        icon={<TrendingUp className="w-8 h-8" />}
        label="Nível"
        value={levelLabels[profile.fitness_level]}
        gradient="from-purple-500 to-pink-600"
      />
      <StatCard
        icon={<Calendar className="w-8 h-8" />}
        label="Semana Atual"
        value={`${weeksPassed} / ${estimatedWeeks}`}
        gradient="from-blue-500 to-teal-600"
      />
      <StatCard
        icon={<Zap className="w-8 h-8" />}
        label="Progresso"
        value={`${Math.round(progress)}%`}
        gradient="from-pink-500 to-purple-600"
      />
      <StatCard
        icon={<Dumbbell className="w-8 h-8" />}
        label="Treinos Gerados"
        value={totalWorkouts.toString()}
        gradient="from-teal-500 to-cyan-600"
      />
      <StatCard
        icon={<Camera className="w-8 h-8" />}
        label="Altura"
        value={`${profile.height} cm`}
        gradient="from-orange-500 to-red-600"
      />
      <StatCard
        icon={<Target className="w-8 h-8" />}
        label="Peso"
        value={`${profile.weight} kg`}
        gradient="from-green-500 to-emerald-600"
      />
      <StatCard
        icon={<TrendingUp className="w-8 h-8" />}
        label="Idade"
        value={`${profile.age} anos`}
        gradient="from-indigo-500 to-purple-600"
      />
    </div>
  );
}

function StatCard({ icon, label, value, gradient }: { icon: React.ReactNode; label: string; value: string; gradient: string }) {
  return (
    <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-2xl p-6 border border-cyan-400/20 shadow-lg hover:scale-105 transition-transform">
      <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${gradient} flex items-center justify-center mb-4`}>
        {icon}
      </div>
      <p className="text-gray-400 text-sm mb-1">{label}</p>
      <p className="text-2xl font-bold text-cyan-300">{value}</p>
    </div>
  );
}
