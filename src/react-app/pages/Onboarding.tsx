import { useState, useEffect } from "react";
import { useAuth } from "@getmocha/users-service/react";
import { useNavigate } from "react-router";
import { Upload, Loader2 } from "lucide-react";

export default function Onboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "male",
    height: "",
    weight: "",
    fitness_level: "beginner",
    goal: "definition",
    has_smartwall: false,
  });

  useEffect(() => {
    if (!user) {
      navigate("/");
      return;
    }

    // Check if user already has a profile
    const checkExistingProfile = async () => {
      try {
        console.log("[ONBOARDING] Verificando se perfil já existe...");
        const profileRes = await fetch("/api/profile");
        
        if (profileRes.ok) {
          const profile = await profileRes.json();
          if (profile && profile.id) {
            console.log("[ONBOARDING] ✅ Perfil já existe, redirecionando para Dashboard");
            navigate("/dashboard");
            return;
          }
        }
        console.log("[ONBOARDING] Perfil não encontrado, mostrando formulário");
      } catch (error) {
        console.error("[ONBOARDING] Erro ao verificar perfil:", error);
      }
    };

    checkExistingProfile();
  }, [user, navigate]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      console.log("[ONBOARDING] Iniciando envio do perfil...");
      
      // Upload photo if provided
      if (photoFile) {
        console.log("[ONBOARDING] Fazendo upload da foto...");
        const photoFormData = new FormData();
        photoFormData.append("photo", photoFile);
        const photoRes = await fetch("/api/photos/upload", {
          method: "POST",
          body: photoFormData,
        });
        
        if (!photoRes.ok) {
          console.error("[ONBOARDING] Erro ao fazer upload da foto");
          throw new Error("Falha ao fazer upload da foto");
        }
        console.log("[ONBOARDING] Foto enviada com sucesso");
      }

      // Save profile
      console.log("[ONBOARDING] Salvando perfil...", formData);
      const profileRes = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          age: parseInt(formData.age),
          gender: formData.gender,
          height: parseFloat(formData.height),
          weight: parseFloat(formData.weight),
          fitness_level: formData.fitness_level,
          goal: formData.goal,
          has_smartwall: formData.has_smartwall,
        }),
      });

      if (!profileRes.ok) {
        console.error("[ONBOARDING] Erro ao salvar perfil:", profileRes.status);
        const errorData = await profileRes.json();
        console.error("[ONBOARDING] Detalhes do erro:", errorData);
        throw new Error("Falha ao salvar perfil");
      }

      const savedProfile = await profileRes.json();
      console.log("[ONBOARDING] ✅ Perfil salvo com sucesso:", savedProfile);

      navigate("/dashboard");
    } catch (error) {
      console.error("[ONBOARDING] ❌ Erro ao salvar perfil:", error);
      alert("Erro ao salvar perfil. Por favor, tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900 text-white py-12 px-6">
      <div className="container mx-auto max-w-2xl">
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-400 mb-4">
            Configure seu Perfil
          </h1>
          <p className="text-cyan-300">
            A IA precisa conhecer você para criar seu plano personalizado
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="bg-gradient-to-br from-purple-800/50 to-blue-900/50 rounded-3xl p-8 border border-cyan-400/20 shadow-2xl">
            {step === 1 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-cyan-300 mb-6">Informações Básicas</h2>
                
                <div>
                  <label className="block text-sm font-medium mb-2">Nome</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium mb-2">Idade</label>
                    <input
                      type="number"
                      required
                      min="13"
                      max="120"
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Sexo</label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                    >
                      <option value="male">Masculino</option>
                      <option value="female">Feminino</option>
                      <option value="other">Outro</option>
                    </select>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium mb-2">Altura (cm)</label>
                    <input
                      type="number"
                      required
                      min="50"
                      max="300"
                      value={formData.height}
                      onChange={(e) => setFormData({ ...formData, height: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Peso (kg)</label>
                    <input
                      type="number"
                      required
                      min="20"
                      max="500"
                      value={formData.weight}
                      onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform"
                >
                  Continuar
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-cyan-300 mb-6">Objetivos e Experiência</h2>

                <div>
                  <label className="block text-sm font-medium mb-2">Nível Atual</label>
                  <select
                    value={formData.fitness_level}
                    onChange={(e) => setFormData({ ...formData, fitness_level: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                  >
                    <option value="beginner">Iniciante</option>
                    <option value="intermediate">Intermediário</option>
                    <option value="advanced">Avançado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Objetivo Principal</label>
                  <select
                    value={formData.goal}
                    onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-purple-900/50 border border-cyan-400/30 focus:border-cyan-400 focus:outline-none transition-colors"
                  >
                    <option value="definition">Definição Muscular</option>
                    <option value="muscle_gain">Ganho de Massa</option>
                    <option value="weight_loss">Emagrecimento</option>
                  </select>
                </div>

                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="smartwall"
                    checked={formData.has_smartwall}
                    onChange={(e) => setFormData({ ...formData, has_smartwall: e.target.checked })}
                    className="w-5 h-5 rounded bg-purple-900/50 border-cyan-400/30"
                  />
                  <label htmlFor="smartwall" className="text-sm">
                    Possuo SmartWall
                  </label>
                </div>

                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="flex-1 py-4 bg-purple-800/50 border border-cyan-400/30 rounded-xl font-semibold hover:bg-purple-700/50 transition-colors"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="flex-1 py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform"
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-cyan-300 mb-6">Foto Corporal</h2>
                <p className="text-gray-300 mb-6">
                  Envie uma foto de corpo inteiro para análise IA (opcional)
                </p>

                <div className="border-2 border-dashed border-cyan-400/30 rounded-xl p-8 text-center hover:border-cyan-400/60 transition-colors">
                  {photoPreview ? (
                    <div className="space-y-4">
                      <img
                        src={photoPreview}
                        alt="Preview"
                        className="max-h-64 mx-auto rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoPreview(null);
                          setPhotoFile(null);
                        }}
                        className="text-cyan-400 hover:text-cyan-300"
                      >
                        Remover foto
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer block">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                      <Upload className="w-12 h-12 mx-auto mb-4 text-cyan-400" />
                      <p className="text-cyan-300 font-medium">Clique para enviar foto</p>
                      <p className="text-sm text-gray-400 mt-2">JPG, PNG até 10MB</p>
                    </label>
                  )}
                </div>

                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="flex-1 py-4 bg-purple-800/50 border border-cyan-400/30 rounded-xl font-semibold hover:bg-purple-700/50 transition-colors"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-4 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-xl font-semibold hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Processando...
                      </>
                    ) : (
                      "Finalizar"
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
