import { useState } from "react";
import { Dumbbell, Camera, Edit2, Save, X, User, Target, TrendingUp, Ruler } from "lucide-react";

interface ProfileCardProps {
  profile: {
    id: number;
    name: string;
    age: number;
    gender: string;
    height: number;
    weight: number;
    fitness_level: string;
    goal: string;
    photo_url: string | null;
  };
  onUpdate: () => void;
}

export default function ProfileCard({ profile, onUpdate }: ProfileCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedWeight, setEditedWeight] = useState(profile.weight);
  const [editedHeight, setEditedHeight] = useState(profile.height);
  const [editedGoal, setEditedGoal] = useState(profile.goal);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const goalLabels: Record<string, string> = {
    definition: "Definição Muscular",
    muscle_gain: "Ganho de Massa",
    weight_loss: "Emagrecimento",
  };

  const fitnessLevelLabels: Record<string, string> = {
    beginner: "Iniciante",
    intermediate: "Intermediário",
    advanced: "Avançado",
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);

      await fetch("/api/photos/upload", {
        method: "POST",
        body: formData,
      });

      onUpdate();
    } catch (error) {
      console.error("Error uploading photo:", error);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          age: profile.age,
          gender: profile.gender,
          height: editedHeight,
          weight: editedWeight,
          fitness_level: profile.fitness_level,
          goal: editedGoal,
        }),
      });

      onUpdate();
      setIsEditing(false);
    } catch (error) {
      console.error("Error updating profile:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEditedWeight(profile.weight);
    setEditedHeight(profile.height);
    setEditedGoal(profile.goal);
    setIsEditing(false);
  };

  return (
    <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-3xl p-6 md:p-8 border border-cyan-400/20 shadow-2xl mb-12 overflow-hidden relative">
      <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl" />
      <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl" />
      
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center">
              <Dumbbell className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-cyan-300">Meu Perfil</h3>
              <p className="text-gray-300 text-sm">Informações e configurações</p>
            </div>
          </div>
          
          {!isEditing ? (
            <button
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform"
            >
              <Edit2 className="w-4 h-4" />
              Editar
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl font-semibold hover:scale-105 transition-transform disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? "Salvando..." : "Salvar"}
              </button>
              <button
                onClick={handleCancel}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-red-500 to-pink-600 rounded-xl font-semibold hover:scale-105 transition-transform"
              >
                <X className="w-4 h-4" />
                Cancelar
              </button>
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Foto de Perfil */}
          <div className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-2xl p-6 border border-cyan-400/20">
            <div className="flex items-center gap-3 mb-4">
              <User className="w-5 h-5 text-cyan-400" />
              <h4 className="text-lg font-bold text-cyan-300">Foto de Perfil</h4>
            </div>
            
            <div className="flex items-center gap-4">
              {profile.photo_url ? (
                <img
                  src={`/api/photos/${profile.photo_url}`}
                  alt="Foto de perfil"
                  className="w-24 h-24 rounded-full object-cover border-2 border-cyan-400/30"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-cyan-500/20 to-purple-600/20 border-2 border-dashed border-cyan-400/30 flex items-center justify-center">
                  <User className="w-12 h-12 text-cyan-400/50" />
                </div>
              )}
              
              <label className="flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                  disabled={uploadingPhoto}
                />
                <div className="px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold hover:scale-105 transition-transform cursor-pointer text-center flex items-center justify-center gap-2">
                  <Camera className="w-5 h-5" />
                  {uploadingPhoto ? "Enviando..." : profile.photo_url ? "Trocar Foto" : "Adicionar Foto"}
                </div>
              </label>
            </div>

            <div className="mt-4 pt-4 border-t border-cyan-400/20">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Nome:</span>
                  <span className="text-gray-200 font-semibold">{profile.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Idade:</span>
                  <span className="text-gray-200 font-semibold">{profile.age} anos</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Nível:</span>
                  <span className="text-gray-200 font-semibold">{fitnessLevelLabels[profile.fitness_level]}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Medidas e Objetivos */}
          <div className="space-y-4">
            {/* Peso */}
            <div className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-2xl p-6 border border-cyan-400/20">
              <div className="flex items-center gap-3 mb-3">
                <TrendingUp className="w-5 h-5 text-cyan-400" />
                <h4 className="text-lg font-bold text-cyan-300">Peso Atual</h4>
              </div>
              
              {isEditing ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={editedWeight}
                    onChange={(e) => setEditedWeight(Number(e.target.value))}
                    className="flex-1 px-4 py-3 bg-purple-900/50 border border-cyan-400/30 rounded-xl text-white font-bold text-xl focus:outline-none focus:border-cyan-400"
                    step="0.1"
                  />
                  <span className="text-gray-300 font-semibold">kg</span>
                </div>
              ) : (
                <p className="text-3xl font-bold text-cyan-300">{profile.weight} kg</p>
              )}
            </div>

            {/* Altura */}
            <div className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-2xl p-6 border border-cyan-400/20">
              <div className="flex items-center gap-3 mb-3">
                <Ruler className="w-5 h-5 text-purple-400" />
                <h4 className="text-lg font-bold text-purple-300">Altura</h4>
              </div>
              
              {isEditing ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={editedHeight}
                    onChange={(e) => setEditedHeight(Number(e.target.value))}
                    className="flex-1 px-4 py-3 bg-purple-900/50 border border-purple-400/30 rounded-xl text-white font-bold text-xl focus:outline-none focus:border-purple-400"
                  />
                  <span className="text-gray-300 font-semibold">cm</span>
                </div>
              ) : (
                <p className="text-3xl font-bold text-purple-300">{profile.height} cm</p>
              )}
            </div>

            {/* Objetivo */}
            <div className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-2xl p-6 border border-cyan-400/20">
              <div className="flex items-center gap-3 mb-3">
                <Target className="w-5 h-5 text-pink-400" />
                <h4 className="text-lg font-bold text-pink-300">Objetivo</h4>
              </div>
              
              {isEditing ? (
                <select
                  value={editedGoal}
                  onChange={(e) => setEditedGoal(e.target.value)}
                  className="w-full px-4 py-3 bg-purple-900/50 border border-pink-400/30 rounded-xl text-white font-bold focus:outline-none focus:border-pink-400"
                >
                  <option value="definition">Definição Muscular</option>
                  <option value="muscle_gain">Ganho de Massa</option>
                  <option value="weight_loss">Emagrecimento</option>
                </select>
              ) : (
                <p className="text-xl font-bold text-pink-300">{goalLabels[profile.goal]}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
