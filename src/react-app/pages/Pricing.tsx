import { useEffect, useState } from "react";
import { useAuth } from "@getmocha/users-service/react";
import { useNavigate } from "react-router";
import { Check, Zap, Crown, ArrowLeft, Loader2 } from "lucide-react";

interface SubscriptionStatus {
  plan: string;
  status: string;
  isActive: boolean;
  currentPeriodEnd?: string;
}

export default function Pricing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingCheckout, setCreatingCheckout] = useState(false);

  useEffect(() => {
    // Allow page to load even if user is not logged in
    if (user) {
      fetchSubscriptionStatus();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchSubscriptionStatus = async () => {
    try {
      const response = await fetch("/api/subscription/status");
      if (response.ok) {
        const data = await response.json();
        setSubscriptionStatus(data);
      }
    } catch (error) {
      console.error("Error fetching subscription status:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = async (interval: 'month' | 'year') => {
    // Check if user is logged in
    if (!user) {
      alert("Você precisa estar logado para assinar. Faça login ou crie uma conta primeiro.");
      navigate("/");
      return;
    }

    setCreatingCheckout(true);
    try {
      const response = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ interval }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Erro ao criar checkout");
      }
      
      const data = await response.json();
      
      if (data.url) {
        // Open Stripe Checkout in a new tab (required because app runs in iframe)
        window.open(data.url, '_blank');
      } else {
        throw new Error("URL de checkout não foi gerada");
      }
    } catch (error: any) {
      console.error("Error creating checkout:", error);
      
      let errorMessage = "Erro ao processar pagamento. ";
      
      if (error.message?.includes("API key") || error.message?.includes("Stripe")) {
        errorMessage += "Sistema de pagamentos não configurado. Entre em contato com o suporte.";
      } else {
        errorMessage += error.message || "Tente novamente mais tarde.";
      }
      
      alert(errorMessage);
    } finally {
      setCreatingCheckout(false);
    }
  };

  const handleManageSubscription = async () => {
    try {
      const response = await fetch("/api/stripe/customer-portal", {
        method: "POST",
      });
      const data = await response.json();
      
      if (data.url) {
        // Open Stripe Customer Portal in a new tab (required because app runs in iframe)
        window.open(data.url, '_blank');
      }
    } catch (error) {
      console.error("Error opening customer portal:", error);
      alert("Erro ao abrir portal de gerenciamento. Tente novamente.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <div className="animate-pulse text-cyan-400 text-xl flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin" />
          Carregando...
        </div>
      </div>
    );
  }

  const isActivePremium = subscriptionStatus?.isActive && subscriptionStatus?.plan === "premium";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      {/* Header */}
      <div className="border-b border-cyan-400/10 bg-black/20 backdrop-blur-xl">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-semibold">Voltar</span>
          </button>
          <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400">
            FitVision AI
          </h1>
          <div className="w-24" /> {/* Spacer for centering */}
        </div>
      </div>

      <div className="container mx-auto px-6 py-16">
        {/* Header Section */}
        <div className="text-center mb-16">
          <h2 className="text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400">
            Escolha seu Plano
          </h2>
          <p className="text-xl text-gray-300">
            Transforme seu corpo com treinos personalizados por IA
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-8 max-w-7xl mx-auto">
          {/* Free Plan */}
          <div className="bg-gradient-to-br from-slate-800/40 to-purple-900/40 rounded-3xl p-8 border border-cyan-400/20 backdrop-blur-sm relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl" />
            
            <div className="relative z-10">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-cyan-300 mb-2">Plano Gratuito</h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-bold">R$ 0</span>
                  <span className="text-gray-400">/mês</span>
                </div>
              </div>

              <ul className="space-y-4 mb-8">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-gray-300">1 geração de treinos quinzenais</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-gray-300">Biblioteca básica de exercícios</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-gray-300">Acompanhamento de progresso</span>
                </li>
                <li className="flex items-start gap-3 opacity-50">
                  <span className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0">✕</span>
                  <span className="text-gray-500">Análise de fotos com IA</span>
                </li>
                <li className="flex items-start gap-3 opacity-50">
                  <span className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0">✕</span>
                  <span className="text-gray-500">Geração ilimitada de treinos</span>
                </li>
                <li className="flex items-start gap-3 opacity-50">
                  <span className="w-5 h-5 text-gray-500 mt-0.5 flex-shrink-0">✕</span>
                  <span className="text-gray-500">Imagens 3D dos exercícios</span>
                </li>
              </ul>

              <button
                disabled
                className="w-full py-4 bg-slate-700/50 border border-cyan-400/30 rounded-xl font-bold text-gray-400 cursor-not-allowed"
              >
                Plano Atual
              </button>
            </div>
          </div>

          {/* Monthly Plan */}
          <div className="bg-gradient-to-br from-purple-900/60 to-pink-900/60 rounded-3xl p-8 border-2 border-purple-400/50 backdrop-blur-sm relative overflow-hidden shadow-2xl shadow-purple-500/50 transform hover:scale-105 transition-transform duration-300">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />
            <div className="absolute top-4 right-4">
              <div className="bg-gradient-to-r from-yellow-400 to-orange-500 text-black px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2">
                <Crown className="w-4 h-4" />
                POPULAR
              </div>
            </div>
            
            <div className="relative z-10">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-purple-300 mb-2">Mensal</h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-bold">R$ 29,90</span>
                  <span className="text-gray-400">/mês</span>
                </div>
              </div>

              <ul className="space-y-4 mb-8">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Geração ILIMITADA de treinos</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Análise de fotos com IA</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Imagens 3D dos exercícios</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Treinos personalizados com IA</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Criação de treinos customizados</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Suporte prioritário</span>
                </li>
              </ul>

              {isActivePremium ? (
                <div className="space-y-3">
                  <div className="w-full py-4 bg-green-600/30 border border-green-400/50 rounded-xl font-bold text-green-300 text-center">
                    ✓ Assinatura Ativa
                  </div>
                  <button
                    onClick={handleManageSubscription}
                    className="w-full py-3 bg-slate-700/50 border border-purple-400/30 rounded-xl font-semibold text-purple-300 hover:bg-slate-700 transition-all duration-300"
                  >
                    Gerenciar Assinatura
                  </button>
                  {subscriptionStatus?.currentPeriodEnd && (
                    <p className="text-xs text-center text-gray-400">
                      Renovação em {new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString('pt-BR')}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => handleSubscribe('month')}
                  disabled={creatingCheckout}
                  className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold hover:from-purple-500 hover:to-pink-500 transition-all duration-300 disabled:opacity-50 flex items-center justify-center gap-3 shadow-lg shadow-purple-500/50 hover:shadow-purple-500/70"
                >
                  {creatingCheckout ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Processando...
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5" />
                      Assinar Mensal
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Annual Plan */}
          <div className="bg-gradient-to-br from-cyan-900/60 to-blue-900/60 rounded-3xl p-8 border-2 border-cyan-400/50 backdrop-blur-sm relative overflow-hidden shadow-2xl shadow-cyan-500/50 transform hover:scale-105 transition-transform duration-300">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl" />
            <div className="absolute top-4 right-4">
              <div className="bg-gradient-to-r from-green-400 to-emerald-500 text-black px-4 py-2 rounded-full text-sm font-bold">
                MELHOR VALOR
              </div>
            </div>
            
            <div className="relative z-10">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-cyan-300 mb-2">Anual</h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-bold">R$ 249,90</span>
                  <span className="text-gray-400">/ano</span>
                </div>
                <p className="text-sm text-green-400 mt-2 font-semibold">
                  💰 Economize R$ 108,90 por ano
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Equivalente a R$ 20,83/mês
                </p>
              </div>

              <ul className="space-y-4 mb-8">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">TODOS os recursos do plano Mensal</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Geração ILIMITADA de treinos</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Análise de fotos com IA</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Imagens 3D dos exercícios</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">Treinos personalizados com IA</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-cyan-400 mt-0.5 flex-shrink-0" />
                  <span className="text-white font-semibold">1 ano de acesso garantido</span>
                </li>
              </ul>

              {isActivePremium ? (
                <div className="space-y-3">
                  <div className="w-full py-4 bg-green-600/30 border border-green-400/50 rounded-xl font-bold text-green-300 text-center">
                    ✓ Assinatura Ativa
                  </div>
                  <button
                    onClick={handleManageSubscription}
                    className="w-full py-3 bg-slate-700/50 border border-cyan-400/30 rounded-xl font-semibold text-cyan-300 hover:bg-slate-700 transition-all duration-300"
                  >
                    Gerenciar Assinatura
                  </button>
                  {subscriptionStatus?.currentPeriodEnd && (
                    <p className="text-xs text-center text-gray-400">
                      Renovação em {new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString('pt-BR')}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => handleSubscribe('year')}
                  disabled={creatingCheckout}
                  className="w-full py-4 bg-gradient-to-r from-cyan-600 to-blue-600 rounded-xl font-bold hover:from-cyan-500 hover:to-blue-500 transition-all duration-300 disabled:opacity-50 flex items-center justify-center gap-3 shadow-lg shadow-cyan-500/50 hover:shadow-cyan-500/70"
                >
                  {creatingCheckout ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Processando...
                    </>
                  ) : (
                    <>
                      <Crown className="w-5 h-5" />
                      Assinar Anual
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Benefits Section */}
        <div className="mt-16 max-w-3xl mx-auto">
          <div className="bg-gradient-to-br from-slate-800/40 to-purple-900/40 rounded-3xl p-8 border border-cyan-400/10 backdrop-blur-sm">
            <h3 className="text-2xl font-bold text-center mb-6 text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
              Por que escolher o Premium?
            </h3>
            <div className="grid md:grid-cols-3 gap-6">
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center">
                  <Zap className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-cyan-300 mb-2">IA Avançada</h4>
                <p className="text-sm text-gray-400">Treinos adaptados ao seu progresso em tempo real</p>
              </div>
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
                  <Crown className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-purple-300 mb-2">Recursos Exclusivos</h4>
                <p className="text-sm text-gray-400">Acesso total a todas as funcionalidades premium</p>
              </div>
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-pink-500 to-red-600 flex items-center justify-center">
                  <Check className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-pink-300 mb-2">Resultados Garantidos</h4>
                <p className="text-sm text-gray-400">Metodologia comprovada para atingir suas metas</p>
              </div>
            </div>
          </div>
        </div>

        {/* FAQ or Trust Section */}
        <div className="mt-12 text-center">
          <p className="text-gray-400 text-sm">
            🔒 Pagamento seguro via Stripe • Cancele quando quiser • Suporte 24/7
          </p>
        </div>
      </div>
    </div>
  );
}
