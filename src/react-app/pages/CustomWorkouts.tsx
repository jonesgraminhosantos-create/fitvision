import { useEffect, useState } from "react";
import { useAuth } from "@getmocha/users-service/react";
import { useNavigate } from "react-router";
import { Dumbbell, LogOut, Trash2, Sparkles, RefreshCw, Home } from "lucide-react";

interface Exercise {
  id: number;
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  difficulty: string;
  image_url: string | null;
}

interface Workout {
  id: number;
  day_of_week: string;
  muscle_group: string;
  goal: string;
  exercises: Exercise[];
}

const daysOfWeek = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
];

const muscleGroups = [
  { value: "peito", label: "Peito" },
  { value: "costas", label: "Costas" },
  { value: "pernas", label: "Pernas" },
  { value: "ombros", label: "Ombros" },
  { value: "bracos", label: "Braços" },
  { value: "abdomen", label: "Abdômen" },
  { value: "corpo_inteiro", label: "Corpo Inteiro" },
];

const goals = [
  { value: "emagrecimento", label: "Emagrecimento" },
  { value: "definicao", label: "Definição" },
  { value: "hipertrofia", label: "Hipertrofia" },
  { value: "condicionamento", label: "Condicionamento" },
];

export default function CustomWorkouts() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [selectedDay, setSelectedDay] = useState<string>("Segunda-feira");
  const [selectedMuscle, setSelectedMuscle] = useState<string>("peito");
  const [selectedGoal, setSelectedGoal] = useState<string>("hipertrofia");
  const [currentWorkout, setCurrentWorkout] = useState<Workout | null>(null);
  const [loading, setLoading] = useState(false);
  const [deletingExerciseId, setDeletingExerciseId] = useState<number | null>(null);

  useEffect(() => {
    if (!user) {
      navigate("/");
    }
  }, [user, navigate]);

  const handleGenerateWorkout = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/custom-workouts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_of_week: selectedDay,
          muscle_group: selectedMuscle,
          goal: selectedGoal,
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        alert(`❌ Erro: ${data.error || 'Falha ao gerar treino'}`);
        return;
      }
      
      setCurrentWorkout(data);
      
      // Show success message
      alert(`✅ Treino personalizado criado! Ele aparecerá no Dashboard em ${selectedDay}.`);
    } catch (error) {
      console.error("Error generating workout:", error);
      alert("❌ Erro ao gerar treino. Verifique se sua chave OpenAI está configurada em Configurações.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteExercise = async (exerciseId: number) => {
    if (!currentWorkout) return;
    
    setDeletingExerciseId(exerciseId);
    try {
      const response = await fetch(`/api/custom-workouts/${currentWorkout.id}/exercises/${exerciseId}`, {
        method: "DELETE",
      });

      const data = await response.json();
      
      if (!response.ok) {
        alert(`❌ Erro: ${data.error || 'Falha ao trocar exercício'}`);
        return;
      }
      
      setCurrentWorkout(data);
    } catch (error) {
      console.error("Error deleting exercise:", error);
      alert("❌ Erro ao trocar exercício. Tente novamente.");
    } finally {
      setDeletingExerciseId(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const difficultyColors = {
    iniciante: "from-green-500 to-emerald-600",
    intermediario: "from-yellow-500 to-orange-600",
    avancado: "from-red-500 to-pink-600",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900 text-white">
      {/* Header */}
      <div className="border-b border-cyan-400/20 bg-purple-900/30 backdrop-blur-sm">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-400">
            FitVision AI - Treinos Personalizados
          </h1>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/dashboard")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-800/50 border border-cyan-400/30 hover:bg-purple-700/50 transition-colors"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-800/50 border border-cyan-400/30 hover:bg-purple-700/50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-12">
        {/* Workout Builder Section */}
        <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-3xl p-6 md:p-8 border border-cyan-400/20 shadow-2xl mb-12">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center">
              <Dumbbell className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-cyan-300">Monte Seu Treino</h2>
              <p className="text-gray-300">Escolha o dia, músculo e objetivo</p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-6">
            {/* Day Selection */}
            <div>
              <label className="block text-cyan-300 font-semibold mb-3">
                Dia da Semana
              </label>
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="w-full px-4 py-3 bg-purple-900/50 border border-cyan-400/30 rounded-xl text-white focus:outline-none focus:border-cyan-400"
              >
                {daysOfWeek.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            {/* Muscle Group Selection */}
            <div>
              <label className="block text-cyan-300 font-semibold mb-3">
                Grupo Muscular
              </label>
              <select
                value={selectedMuscle}
                onChange={(e) => setSelectedMuscle(e.target.value)}
                className="w-full px-4 py-3 bg-purple-900/50 border border-cyan-400/30 rounded-xl text-white focus:outline-none focus:border-cyan-400"
              >
                {muscleGroups.map((muscle) => (
                  <option key={muscle.value} value={muscle.value}>
                    {muscle.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Goal Selection */}
            <div>
              <label className="block text-cyan-300 font-semibold mb-3">
                Objetivo
              </label>
              <select
                value={selectedGoal}
                onChange={(e) => setSelectedGoal(e.target.value)}
                className="w-full px-4 py-3 bg-purple-900/50 border border-cyan-400/30 rounded-xl text-white focus:outline-none focus:border-cyan-400"
              >
                {goals.map((goal) => (
                  <option key={goal.value} value={goal.value}>
                    {goal.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleGenerateWorkout}
            disabled={loading}
            className="w-full py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-bold text-lg hover:scale-105 transition-transform disabled:opacity-50 flex items-center justify-center gap-3"
          >
            <Sparkles className="w-6 h-6" />
            {loading ? "Gerando Treino com IA..." : "Gerar Treino Inteligente"}
          </button>
        </div>

        {/* Current Workout Display */}
        {currentWorkout && (
          <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-3xl p-6 md:p-8 border border-cyan-400/20 shadow-2xl">
            <div className="mb-6">
              <h3 className="text-2xl font-bold text-cyan-300 mb-2">
                {currentWorkout.day_of_week} - {muscleGroups.find(m => m.value === currentWorkout.muscle_group)?.label}
              </h3>
              <p className="text-gray-300">
                Objetivo: {goals.find(g => g.value === currentWorkout.goal)?.label}
              </p>
            </div>

            <div className="grid gap-6">
              {currentWorkout.exercises.map((exercise) => (
                <div
                  key={exercise.id}
                  className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-2xl overflow-hidden border border-cyan-400/20 hover:border-cyan-400/40 transition-all"
                >
                  <div className="grid md:grid-cols-3 gap-6 p-6">
                    {/* Exercise Image */}
                    <div className="md:col-span-1">
                      {exercise.image_url ? (
                        <img
                          src={exercise.image_url}
                          alt={exercise.name}
                          className="w-full h-64 object-cover rounded-xl border-2 border-cyan-400/30"
                        />
                      ) : (
                        <div className="w-full h-64 bg-gradient-to-br from-purple-900/30 to-blue-900/30 rounded-xl border-2 border-dashed border-cyan-400/30 flex items-center justify-center">
                          <div className="text-center">
                            <RefreshCw className="w-12 h-12 mx-auto mb-2 text-cyan-400/50 animate-spin" />
                            <p className="text-gray-400 text-sm">Gerando imagem...</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Exercise Details */}
                    <div className="md:col-span-2 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between mb-4">
                          <div>
                            <h4 className="text-xl font-bold text-cyan-300 mb-2">
                              {exercise.name}
                            </h4>
                            <div className={`inline-block px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r ${difficultyColors[exercise.difficulty as keyof typeof difficultyColors]}`}>
                              {exercise.difficulty.charAt(0).toUpperCase() + exercise.difficulty.slice(1)}
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteExercise(exercise.id)}
                            disabled={deletingExerciseId === exercise.id}
                            className="px-4 py-2 bg-gradient-to-r from-red-500 to-pink-600 rounded-xl font-semibold hover:scale-105 transition-transform disabled:opacity-50 flex items-center gap-2"
                          >
                            {deletingExerciseId === exercise.id ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                Trocando...
                              </>
                            ) : (
                              <>
                                <Trash2 className="w-4 h-4" />
                                Excluir
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                          <div className="bg-gradient-to-br from-cyan-500/10 to-blue-600/10 rounded-xl p-4 border border-cyan-400/20">
                            <p className="text-sm text-gray-400 mb-1">Séries</p>
                            <p className="text-2xl font-bold text-cyan-300">{exercise.sets}</p>
                          </div>
                          <div className="bg-gradient-to-br from-purple-500/10 to-pink-600/10 rounded-xl p-4 border border-purple-400/20">
                            <p className="text-sm text-gray-400 mb-1">Repetições</p>
                            <p className="text-2xl font-bold text-purple-300">{exercise.reps}</p>
                          </div>
                          <div className="bg-gradient-to-br from-pink-500/10 to-orange-600/10 rounded-xl p-4 border border-pink-400/20">
                            <p className="text-sm text-gray-400 mb-1">Descanso</p>
                            <p className="text-2xl font-bold text-pink-300">{exercise.rest_seconds}s</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!currentWorkout && (
          <div className="text-center py-12">
            <Dumbbell className="w-16 h-16 mx-auto mb-4 text-cyan-400 opacity-50" />
            <p className="text-gray-300 text-lg">
              Selecione as opções acima e clique em "Gerar Treino Inteligente"
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
