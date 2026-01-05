import { useLocation, useNavigate } from "react-router";
import { ArrowLeft, Play, CheckCircle2, Sparkles } from "lucide-react";
import { useState } from "react";

interface Exercise {
  name: string;
  sets: number;
  reps: string;
  image_url?: string | null;
}

interface Workout {
  id: number;
  week_number: number;
  workout_type: string;
  exercises: Exercise[];
  is_completed: boolean;
}

export default function Workout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [workout, setWorkout] = useState<Workout>(location.state?.workout as Workout);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [selectedExerciseIndex, setSelectedExerciseIndex] = useState<number | null>(null);
  const [generatingImage, setGeneratingImage] = useState(false);

  const generateExerciseImage = async (exerciseIndex: number) => {
    if (!workout?.id) return;
    
    setGeneratingImage(true);
    console.log(`🎨 Gerando imagem para exercício ${exerciseIndex}...`);
    
    try {
      const response = await fetch(`/api/workouts/${workout.id}/exercises/${exerciseIndex}/generate-image`, {
        method: 'POST',
      });
      
      if (response.ok) {
        const data = await response.json();
        
        // Update the workout with the new image URL
        const updatedExercises = [...workout.exercises];
        updatedExercises[exerciseIndex] = {
          ...updatedExercises[exerciseIndex],
          image_url: data.image_url
        };
        
        const updatedWorkout = {
          ...workout,
          exercises: updatedExercises
        };
        
        setWorkout(updatedWorkout);
        
        // Also update selected exercise if it's the same one
        if (selectedExercise && selectedExerciseIndex === exerciseIndex) {
          setSelectedExercise({
            ...selectedExercise,
            image_url: data.image_url
          });
        }
        
        console.log("✅ Imagem gerada com sucesso!");
      } else {
        const error = await response.json();
        console.error("❌ Erro ao gerar imagem:", error);
        alert(error.error || "Erro ao gerar imagem");
      }
    } catch (error) {
      console.error("❌ Erro ao gerar imagem:", error);
      alert("Erro ao gerar imagem");
    } finally {
      setGeneratingImage(false);
    }
  };

  if (!workout) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900 flex items-center justify-center text-white">
        <div className="text-center">
          <p className="text-xl mb-4">Treino não encontrado</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900 text-white">
      {/* Header */}
      <div className="border-b border-cyan-400/20 bg-purple-900/30 backdrop-blur-sm">
        <div className="container mx-auto px-6 py-4">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-cyan-300 hover:text-cyan-400 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            Voltar ao Dashboard
          </button>
        </div>
      </div>

      <div className="container mx-auto px-6 py-12">
        {/* Workout Header */}
        <div className="mb-12">
          <div className="inline-block px-4 py-2 bg-cyan-500/20 border border-cyan-400/40 rounded-full text-cyan-300 text-sm font-medium mb-4">
            Semana {workout.week_number}
          </div>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-400">
            {workout.workout_type}
          </h1>
          <p className="text-cyan-300 text-lg">{workout.exercises.length} exercícios para completar</p>
        </div>

        {/* Exercises Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {workout.exercises.map((exercise, index) => (
            <div
              key={index}
              className="group bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-2xl p-6 border border-cyan-400/20 hover:border-cyan-400/60 hover:scale-105 transition-all duration-300 cursor-pointer"
              onClick={() => {
                setSelectedExercise(exercise);
                setSelectedExerciseIndex(index);
              }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center font-bold text-lg">
                  {index + 1}
                </div>
                <CheckCircle2 className="w-6 h-6 text-gray-600 group-hover:text-cyan-400 transition-colors" />
              </div>

              <h3 className="text-xl font-bold text-cyan-300 mb-3">{exercise.name}</h3>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between py-2 px-3 bg-purple-900/50 rounded-lg">
                  <span className="text-gray-400">Séries</span>
                  <span className="text-white font-semibold">{exercise.sets}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3 bg-purple-900/50 rounded-lg">
                  <span className="text-gray-400">Repetições</span>
                  <span className="text-white font-semibold">{exercise.reps}</span>
                </div>
              </div>

              {exercise.image_url ? (
                <div className="mt-4 relative overflow-hidden rounded-lg border border-cyan-400/30">
                  <img 
                    src={exercise.image_url} 
                    alt={`Demonstração ${exercise.name}`}
                    className="w-full h-32 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-2">
                    <span className="text-white text-xs font-semibold">✨ Imagem AI 3D</span>
                  </div>
                </div>
              ) : (
                <div className="mt-4 h-32 bg-purple-900/30 rounded-lg border border-cyan-400/30 flex items-center justify-center">
                  <div className="text-center">
                    <Sparkles className="w-8 h-8 mx-auto mb-2 text-cyan-400" />
                    <p className="text-xs text-gray-400">Clique para gerar</p>
                  </div>
                </div>
              )}

              <button
                className="mt-4 w-full py-3 bg-gradient-to-r from-cyan-500/20 to-purple-600/20 border border-cyan-400/30 rounded-lg text-cyan-300 font-medium hover:bg-cyan-500/30 transition-colors flex items-center justify-center gap-2"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedExercise(exercise);
                  setSelectedExerciseIndex(index);
                }}
              >
                <Play className="w-4 h-4" />
                Ver detalhes
              </button>
            </div>
          ))}
        </div>

        {/* AI Coach Tips */}
        <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-3xl p-8 border border-cyan-400/20 shadow-2xl">
          <h3 className="text-2xl font-bold text-cyan-300 mb-4">💬 Coach IA</h3>
          <div className="space-y-4 text-gray-300">
            <p>
              <span className="text-cyan-400 font-semibold">Dica:</span> Mantenha a postura correta durante todo o exercício para evitar lesões e maximizar resultados.
            </p>
            <p>
              <span className="text-cyan-400 font-semibold">Lembre-se:</span> A consistência é mais importante que a intensidade. Complete todos os treinos da semana!
            </p>
            <p>
              <span className="text-cyan-400 font-semibold">Meta:</span> Este treino foi personalizado para {workout.workout_type.toLowerCase()}. Dê o seu melhor!
            </p>
          </div>
        </div>
      </div>

      {/* Exercise Detail Modal */}
      {selectedExercise && selectedExerciseIndex !== null && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-6"
          onClick={() => {
            setSelectedExercise(null);
            setSelectedExerciseIndex(null);
          }}
        >
          <div
            className="bg-gradient-to-br from-purple-900 to-blue-900 rounded-3xl p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-cyan-400/30 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-6">
              <h3 className="text-3xl font-bold text-cyan-300">{selectedExercise.name}</h3>
              <button
                onClick={() => {
                  setSelectedExercise(null);
                  setSelectedExerciseIndex(null);
                }}
                className="text-gray-400 hover:text-white text-2xl"
              >
                ×
              </button>
            </div>

            <div className="space-y-4 mb-6">
              <div className="flex items-center gap-4 p-4 bg-purple-900/50 rounded-xl">
                <div className="text-cyan-400 font-semibold">Séries:</div>
                <div className="text-white text-lg">{selectedExercise.sets}</div>
              </div>
              <div className="flex items-center gap-4 p-4 bg-purple-900/50 rounded-xl">
                <div className="text-cyan-400 font-semibold">Repetições:</div>
                <div className="text-white text-lg">{selectedExercise.reps}</div>
              </div>
            </div>

            {selectedExercise.image_url ? (
              <div className="bg-purple-900/50 rounded-xl p-4 mb-6">
                <p className="text-cyan-400 font-semibold mb-3">Imagem AI 3D do Exercício:</p>
                <div className="relative rounded-lg border-2 border-cyan-400/30">
                  <img 
                    src={selectedExercise.image_url} 
                    alt={`Demonstração ${selectedExercise.name}`}
                    className="w-full h-auto"
                  />
                  <div className="absolute top-3 right-3 bg-cyan-500/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold">
                    ✨ Gerado por IA
                  </div>
                </div>
                <p className="text-gray-400 text-sm mt-3">
                  💡 Observe a posição do corpo e os músculos destacados em vermelho para executar corretamente.
                </p>
              </div>
            ) : (
              <div className="bg-purple-900/50 rounded-xl p-6 mb-6 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-cyan-500/20 to-purple-600/20 border border-cyan-400/30 flex items-center justify-center">
                  <Sparkles className="w-8 h-8 text-cyan-400" />
                </div>
                <p className="text-gray-300 mb-4">
                  <span className="text-cyan-400 font-semibold">Gerar imagem AI 3D do exercício</span>
                </p>
                <p className="text-gray-400 text-sm mb-4">
                  Clique no botão abaixo para gerar uma demonstração visual do exercício usando IA.
                </p>
                <button
                  onClick={() => generateExerciseImage(selectedExerciseIndex)}
                  disabled={generatingImage}
                  className="w-full py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {generatingImage ? (
                    <>
                      <div className="w-5 h-5 border-3 border-white border-t-transparent rounded-full animate-spin"></div>
                      Gerando imagem...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Gerar Imagem AI 3D
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              onClick={() => {
                setSelectedExercise(null);
                setSelectedExerciseIndex(null);
              }}
              className="w-full py-4 bg-gradient-to-r from-gray-700 to-gray-800 rounded-xl font-semibold hover:scale-105 transition-transform"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
