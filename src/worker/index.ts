import { Hono } from "hono";
import {
  authMiddleware,
  getOAuthRedirectUrl,
  exchangeCodeForSessionToken,
  deleteSession,
  MOCHA_SESSION_TOKEN_COOKIE_NAME,
} from "@getmocha/users-service/backend";
import { getCookie, setCookie } from "hono/cookie";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import OpenAI from "openai";
import Stripe from "stripe";

interface Env {
  DB: D1Database;
  R2_BUCKET: R2Bucket;
  MOCHA_USERS_SERVICE_API_URL: string;
  MOCHA_USERS_SERVICE_API_KEY: string;
  API_KEI_OPENAI: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_PUBLISHABLE_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
}

const app = new Hono<{ Bindings: Env }>();

// Helper function to check if user has active subscription
async function hasActiveSubscription(userId: string, db: D1Database): Promise<boolean> {
  const subscription = await db.prepare(
    "SELECT status, current_period_end FROM user_subscriptions WHERE user_id = ?"
  )
    .bind(userId)
    .first();

  if (!subscription) {
    return false;
  }

  // Check if subscription is active and not expired
  if (subscription.status === 'active') {
    if (subscription.current_period_end) {
      const expirationDate = new Date(subscription.current_period_end as string);
      return expirationDate > new Date();
    }
    return true;
  }

  return false;
}

// Stripe endpoints
app.post("/api/stripe/create-checkout", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json();
  const interval = body.interval || 'month'; // 'month' or 'year'
  
  // Check if Stripe keys are configured
  if (!c.env.STRIPE_SECRET_KEY || c.env.STRIPE_SECRET_KEY.trim() === "") {
    console.error("STRIPE_SECRET_KEY não configurada");
    return c.json({ 
      error: "Sistema de pagamentos não configurado. Entre em contato com o administrador para configurar as chaves do Stripe." 
    }, 500);
  }
  
  const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-12-15.clover",
  });

  try {
    // Check if user already has subscription
    const existingSub = await c.env.DB.prepare(
      "SELECT stripe_customer_id FROM user_subscriptions WHERE user_id = ?"
    )
      .bind(user.id)
      .first();

    let customerId = existingSub?.stripe_customer_id as string | undefined;

    // Create or retrieve Stripe customer
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          user_id: user.id,
        },
      });
      customerId = customer.id;

      // Store customer ID
      if (existingSub) {
        await c.env.DB.prepare(
          "UPDATE user_subscriptions SET stripe_customer_id = ? WHERE user_id = ?"
        )
          .bind(customerId, user.id)
          .run();
      } else {
        await c.env.DB.prepare(
          "INSERT INTO user_subscriptions (user_id, stripe_customer_id, plan) VALUES (?, ?, ?)"
        )
          .bind(user.id, customerId, 'free')
          .run();
      }
    }

    // Use real Stripe Price IDs
    const priceId = interval === 'year' 
      ? 'price_1Sm2yMDe9z6KJN8EN7SxWXyI' // Anual: R$ 249,90/ano
      : 'price_1Slz5cDe9z6KJN8EZPVqexIV'; // Mensal: R$ 29,90/mês

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${new URL(c.req.url).origin}/dashboard?success=true`,
      cancel_url: `${new URL(c.req.url).origin}/pricing?canceled=true`,
      metadata: {
        user_id: user.id,
      },
    });

    return c.json({ url: session.url });
  } catch (error: any) {
    console.error('Erro ao criar checkout:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.post("/api/stripe/customer-portal", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-12-15.clover",
  });

  try {
    const subscription = await c.env.DB.prepare(
      "SELECT stripe_customer_id FROM user_subscriptions WHERE user_id = ?"
    )
      .bind(user.id)
      .first();

    if (!subscription?.stripe_customer_id) {
      return c.json({ error: 'Assinatura não encontrada' }, 404);
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id as string,
      return_url: `${new URL(c.req.url).origin}/dashboard`,
    });

    return c.json({ url: session.url });
  } catch (error: any) {
    console.error('Erro ao criar portal:', error);
    return c.json({ error: error.message }, 500);
  }
});

app.post("/api/stripe/webhook", async (c) => {
  const stripe = new Stripe(c.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-12-15.clover",
  });

  const signature = c.req.header('stripe-signature');
  if (!signature) {
    return c.json({ error: 'No signature' }, 400);
  }

  try {
    const body = await c.req.text();
    const event = stripe.webhooks.constructEvent(
      body,
      signature,
      c.env.STRIPE_WEBHOOK_SECRET
    );

    console.log('Stripe webhook event:', event.type);

    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as any;
        const userId = subscription.metadata?.user_id;

        if (userId) {
          const currentPeriodEnd = subscription.current_period_end 
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : null;

          await c.env.DB.prepare(
            `UPDATE user_subscriptions 
             SET stripe_subscription_id = ?, plan = ?, status = ?, 
                 current_period_end = ?, updated_at = CURRENT_TIMESTAMP
             WHERE user_id = ?`
          )
            .bind(
              subscription.id,
              'premium',
              subscription.status,
              currentPeriodEnd,
              userId
            )
            .run();
          
          console.log(`Assinatura atualizada para usuário ${userId}`);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as any;
        const userId = subscription.metadata?.user_id;

        if (userId) {
          await c.env.DB.prepare(
            `UPDATE user_subscriptions 
             SET plan = ?, status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE user_id = ?`
          )
            .bind('free', 'canceled', userId)
            .run();
          
          console.log(`Assinatura cancelada para usuário ${userId}`);
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as any;
        const customerId = invoice.customer as string;

        const subscription = await c.env.DB.prepare(
          "SELECT user_id FROM user_subscriptions WHERE stripe_customer_id = ?"
        )
          .bind(customerId)
          .first();

        if (subscription) {
          await c.env.DB.prepare(
            `UPDATE user_subscriptions 
             SET status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE user_id = ?`
          )
            .bind('past_due', subscription.user_id)
            .run();
          
          console.log(`Pagamento falhou para usuário ${subscription.user_id}`);
        }
        break;
      }
    }

    return c.json({ received: true });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return c.json({ error: error.message }, 400);
  }
});

app.get("/api/subscription/status", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  try {
    const subscription = await c.env.DB.prepare(
      "SELECT * FROM user_subscriptions WHERE user_id = ?"
    )
      .bind(user.id)
      .first();

    const hasActive = await hasActiveSubscription(user.id, c.env.DB);

    return c.json({
      plan: subscription?.plan || 'free',
      status: subscription?.status || 'inactive',
      isActive: hasActive,
      currentPeriodEnd: subscription?.current_period_end,
    });
  } catch (error) {
    console.error("Error fetching subscription status:", error);
    // Return default free plan if there's an error
    return c.json({
      plan: 'free',
      status: 'inactive',
      isActive: false,
      currentPeriodEnd: null,
    });
  }
});

// Auth endpoints
app.get("/api/oauth/google/redirect_url", async (c) => {
  const redirectUrl = await getOAuthRedirectUrl("google", {
    apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
    apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
  });
  return c.json({ redirectUrl }, 200);
});

app.post("/api/sessions", async (c) => {
  const body = await c.req.json();
  if (!body.code) {
    return c.json({ error: "No authorization code provided" }, 400);
  }

  const sessionToken = await exchangeCodeForSessionToken(body.code, {
    apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
    apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
  });

  setCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: true,
    maxAge: 60 * 24 * 60 * 60,
  });

  return c.json({ success: true }, 200);
});

app.get("/api/users/me", authMiddleware, async (c) => {
  return c.json(c.get("user"));
});

app.get("/api/logout", async (c) => {
  const sessionToken = getCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME);
  if (typeof sessionToken === "string") {
    await deleteSession(sessionToken, {
      apiUrl: c.env.MOCHA_USERS_SERVICE_API_URL,
      apiKey: c.env.MOCHA_USERS_SERVICE_API_KEY,
    });
  }

  setCookie(c, MOCHA_SESSION_TOKEN_COOKIE_NAME, "", {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: true,
    maxAge: 0,
  });

  return c.json({ success: true }, 200);
});

// Profile endpoints
const profileSchema = z.object({
  name: z.string(),
  age: z.number().int().min(13).max(120),
  gender: z.enum(["male", "female", "other"]),
  height: z.number().min(50).max(300),
  weight: z.number().min(20).max(500),
  fitness_level: z.enum(["beginner", "intermediate", "advanced"]),
  goal: z.enum(["definition", "muscle_gain", "weight_loss"]),
  has_smartwall: z.boolean().optional(),
});

app.get("/api/profile", authMiddleware, async (c) => {
  const user = c.get("user")!;
  console.log(`[PROFILE] Buscando perfil para user_id: ${user.id}`);
  
  try {
    const profile = await c.env.DB.prepare(
      "SELECT * FROM user_profiles WHERE user_id = ?"
    )
      .bind(user.id)
      .first();

    if (profile) {
      console.log(`[PROFILE] ✅ Perfil encontrado para user_id: ${user.id}, nome: ${profile.name}`);
      console.log(`[PROFILE] Retornando perfil:`, JSON.stringify(profile));
      return c.json(profile);
    } else {
      console.log(`[PROFILE] ❌ Nenhum perfil encontrado para user_id: ${user.id}`);
      return c.json({ error: "Profile not found" }, 404);
    }
  } catch (error) {
    console.error(`[PROFILE] ❌ Erro ao buscar perfil para user_id: ${user.id}`, error);
    return c.json({ error: "Erro ao buscar perfil" }, 500);
  }
});

app.post(
  "/api/profile",
  authMiddleware,
  zValidator("json", profileSchema),
  async (c) => {
    const user = c.get("user")!;
    const data = c.req.valid("json");

    console.log(`[PROFILE] Salvando perfil para user_id: ${user.id}, nome: ${data.name}`);

    try {
      const existing = await c.env.DB.prepare(
        "SELECT id FROM user_profiles WHERE user_id = ?"
      )
        .bind(user.id)
        .first();

      if (existing) {
        console.log(`[PROFILE] Atualizando perfil existente id: ${existing.id}`);
        await c.env.DB.prepare(
          `UPDATE user_profiles SET 
           name = ?, age = ?, gender = ?, height = ?, weight = ?,
           fitness_level = ?, goal = ?, has_smartwall = ?, updated_at = CURRENT_TIMESTAMP
           WHERE user_id = ?`
        )
          .bind(
            data.name,
            data.age,
            data.gender,
            data.height,
            data.weight,
            data.fitness_level,
            data.goal,
            data.has_smartwall ? 1 : 0,
            user.id
          )
          .run();
      } else {
        console.log(`[PROFILE] Criando novo perfil`);
        const result = await c.env.DB.prepare(
          `INSERT INTO user_profiles 
           (user_id, name, age, gender, height, weight, fitness_level, goal, has_smartwall)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            user.id,
            data.name,
            data.age,
            data.gender,
            data.height,
            data.weight,
            data.fitness_level,
            data.goal,
            data.has_smartwall ? 1 : 0
          )
          .run();
        console.log(`[PROFILE] Perfil criado com id: ${result.meta.last_row_id}`);
      }

      const profile = await c.env.DB.prepare(
        "SELECT * FROM user_profiles WHERE user_id = ?"
      )
        .bind(user.id)
        .first();

      if (profile) {
        console.log(`[PROFILE] ✅ Perfil salvo com sucesso para user_id: ${user.id}`);
      } else {
        console.error(`[PROFILE] ❌ ERRO: Perfil não encontrado após salvar para user_id: ${user.id}`);
      }

      return c.json(profile);
    } catch (error) {
      console.error(`[PROFILE] ❌ Erro ao salvar perfil para user_id: ${user.id}`, error);
      return c.json({ error: "Erro ao salvar perfil" }, 500);
    }
  }
);



// Photo upload endpoint
app.post("/api/photos/upload", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const formData = await c.req.formData();
  const file = formData.get("photo") as File;

  if (!file) {
    return c.json({ error: "No photo provided" }, 400);
  }

  const arrayBuffer = await file.arrayBuffer();
  const key = `profiles/${user.id}/${Date.now()}-${file.name}`;

  await c.env.R2_BUCKET.put(key, arrayBuffer, {
    httpMetadata: {
      contentType: file.type,
    },
  });

  // Update profile with photo URL
  await c.env.DB.prepare(
    "UPDATE user_profiles SET photo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?"
  )
    .bind(key, user.id)
    .run();

  return c.json({ key, url: `/api/photos/${key}` });
});

// Projection photo upload endpoint
app.post("/api/photos/projection-upload", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const formData = await c.req.formData();
  const file = formData.get("photo") as File;

  if (!file) {
    return c.json({ error: "No photo provided" }, 400);
  }

  const arrayBuffer = await file.arrayBuffer();
  const key = `projections/${user.id}/${Date.now()}-${file.name}`;

  await c.env.R2_BUCKET.put(key, arrayBuffer, {
    httpMetadata: {
      contentType: file.type,
    },
  });

  // Update profile with projection photo URL
  await c.env.DB.prepare(
    "UPDATE user_profiles SET projection_photo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?"
  )
    .bind(key, user.id)
    .run();

  return c.json({ key, url: `/api/photos/${key}` });
});

app.get("/api/photos/*", async (c) => {
  const key = c.req.path.replace("/api/photos/", "");
  const object = await c.env.R2_BUCKET.get(key);

  if (!object) {
    return c.json({ error: "Photo not found" }, 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);

  return c.body(object.body, { headers });
});

// Evaluation endpoints
app.post("/api/evaluations/upload", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const formData = await c.req.formData();
  const file = formData.get("photo") as File;

  if (!file) {
    return c.json({ error: "No photo provided" }, 400);
  }

  const arrayBuffer = await file.arrayBuffer();
  const key = `evaluations/${user.id}/${Date.now()}-${file.name}`;

  await c.env.R2_BUCKET.put(key, arrayBuffer, {
    httpMetadata: {
      contentType: file.type,
    },
  });

  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  // Generate AI analysis using OpenAI
  const openaiKey = c.env.API_KEI_OPENAI;
  if (!openaiKey) {
    return c.json({ error: "OpenAI API key not configured" }, 500);
  }

  const openai = new OpenAI({ apiKey: openaiKey });

  const goalLabels: Record<string, string> = {
    definition: "definição muscular",
    muscle_gain: "ganho de massa muscular",
    weight_loss: "perda de peso e emagrecimento",
  };

  const fitnessLabels: Record<string, string> = {
    beginner: "iniciante",
    intermediate: "intermediário",
    advanced: "avançado",
  };

  const analysisPrompt = `Você é um personal trainer expert. Analise esta pessoa com base nos seguintes dados:

Objetivo: ${goalLabels[profile.goal as string]}
Nível de condicionamento: ${fitnessLabels[profile.fitness_level as string]}
Idade: ${profile.age} anos
Peso: ${profile.weight} kg
Altura: ${profile.height} cm

Forneça uma análise detalhada e motivadora em até 200 palavras incluindo:
1. Avaliação visual do estado físico atual
2. Pontos fortes identificados
3. Áreas de melhoria
4. Recomendações específicas de treino alinhadas ao objetivo
5. Expectativas realistas de progresso em 2 semanas

Use um tom profissional, motivador e encorajador.`;

  let aiAnalysis = "Análise da IA em processamento...";
  
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Você é um personal trainer profissional expert." },
        { role: "user", content: analysisPrompt }
      ],
      temperature: 0.7,
      max_tokens: 500,
    });

    aiAnalysis = response.choices[0].message.content || "Não foi possível gerar análise no momento.";
  } catch (error) {
    console.error("Error generating AI analysis:", error);
  }

  // Store evaluation
  const evaluationResult = await c.env.DB.prepare(
    `INSERT INTO user_evaluations (user_id, evaluation_photo_url, ai_analysis, evaluation_date)
     VALUES (?, ?, ?, DATE('now'))`
  )
    .bind(user.id, key, aiAnalysis)
    .run();

  const evaluation = await c.env.DB.prepare(
    "SELECT * FROM user_evaluations WHERE id = ?"
  )
    .bind(evaluationResult.meta.last_row_id)
    .first();

  return c.json({ evaluation });
});

app.get("/api/evaluations/latest", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const evaluation = await c.env.DB.prepare(
    "SELECT * FROM user_evaluations WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
  )
    .bind(user.id)
    .first();

  return c.json(evaluation);
});

// Workout generation endpoint
app.post("/api/workouts/generate", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found. Complete onboarding first." }, 400);
  }

  // Get latest evaluation with AI analysis
  const latestEvaluation = await c.env.DB.prepare(
    "SELECT * FROM user_evaluations WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
  )
    .bind(user.id)
    .first();

  // Get current bi-weekly period number (14 days) based on when they started
  const firstWorkout = await c.env.DB.prepare(
    "SELECT MIN(week_number) as min_week FROM workouts WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  const biweeklyPeriod = firstWorkout?.min_week ? 
    Math.floor((Date.now() - new Date(profile.created_at as string).getTime()) / (14 * 24 * 60 * 60 * 1000)) + 1 : 
    1;

  // Generate workout based on profile AND evaluation analysis
  const workouts = await generateWorkoutPlan(profile, c.env, latestEvaluation);

  // Store workouts in database and collect IDs for image generation
  const workoutRecords = [];
  for (const workout of workouts) {
    const result = await c.env.DB.prepare(
      `INSERT INTO workouts (user_id, week_number, workout_type, exercises, day_of_week)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(user.id, biweeklyPeriod, workout.type, JSON.stringify(workout.exercises), workout.day)
      .run();
    
    workoutRecords.push({
      id: result.meta.last_row_id,
      exercises: workout.exercises
    });
  }

  // Don't generate images automatically - they'll be generated on-demand
  return c.json({ week: biweeklyPeriod, workouts });
});

app.get("/api/workouts", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM workouts WHERE user_id = ? ORDER BY week_number DESC, created_at DESC"
  )
    .bind(user.id)
    .all();

  return c.json(results.map(w => ({
    ...w,
    exercises: JSON.parse(w.exercises as string)
  })));
});

app.get("/api/workouts/current", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const profile = await c.env.DB.prepare(
    "SELECT created_at FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  const currentWeek = Math.floor((Date.now() - new Date(profile.created_at as string).getTime()) / (14 * 24 * 60 * 60 * 1000)) + 1;

  // Get auto-generated workouts
  const { results: autoWorkouts } = await c.env.DB.prepare(
    "SELECT * FROM workouts WHERE user_id = ? AND week_number = ?"
  )
    .bind(user.id, currentWeek)
    .all();

  // Get custom workouts
  const { results: customWorkouts } = await c.env.DB.prepare(
    "SELECT * FROM custom_workouts WHERE user_id = ?"
  )
    .bind(user.id)
    .all();

  // Get exercises for each custom workout
  const customWorkoutsWithExercises = await Promise.all(
    customWorkouts.map(async (workout: any) => {
      const { results: exercises } = await c.env.DB.prepare(
        "SELECT * FROM custom_exercises WHERE workout_id = ?"
      )
        .bind(workout.id)
        .all();

      return {
        id: workout.id,
        day_of_week: workout.day_of_week,
        workout_type: `${workout.muscle_group.charAt(0).toUpperCase() + workout.muscle_group.slice(1)} - ${workout.goal.charAt(0).toUpperCase() + workout.goal.slice(1)}`,
        exercises: exercises.map((ex: any) => ({
          name: ex.name,
          sets: ex.sets,
          reps: ex.reps,
          rest: ex.rest_seconds,
          difficulty: ex.difficulty,
          image_url: ex.image_url,
        })),
        is_custom: true,
      };
    })
  );

  // Merge workouts - custom workouts override auto-generated ones for the same day
  const workoutMap = new Map();

  // First add auto-generated workouts
  autoWorkouts.forEach((w: any) => {
    workoutMap.set(w.day_of_week, {
      ...w,
      exercises: JSON.parse(w.exercises as string),
      is_custom: false,
    });
  });

  // Then override with custom workouts
  customWorkoutsWithExercises.forEach((w: any) => {
    workoutMap.set(w.day_of_week, w);
  });

  // Convert map to array and sort by day order
  const dayOrder = [
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
    "Domingo",
  ];

  const sortedWorkouts = Array.from(workoutMap.values()).sort((a, b) => {
    return dayOrder.indexOf(a.day_of_week) - dayOrder.indexOf(b.day_of_week);
  });

  return c.json({
    week: currentWeek,
    workouts: sortedWorkouts,
  });
});

// Delete individual workout
app.delete("/api/workouts/:workoutId", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const workoutId = c.req.param("workoutId");

  const workout = await c.env.DB.prepare(
    "SELECT id FROM workouts WHERE id = ? AND user_id = ?"
  )
    .bind(workoutId, user.id)
    .first();

  if (!workout) {
    return c.json({ error: "Workout not found" }, 404);
  }

  await c.env.DB.prepare("DELETE FROM workouts WHERE id = ?")
    .bind(workoutId)
    .run();

  return c.json({ success: true });
});

// Replace individual workout
app.post("/api/workouts/:workoutId/replace", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const workoutId = c.req.param("workoutId");

  const workout = await c.env.DB.prepare(
    "SELECT * FROM workouts WHERE id = ? AND user_id = ?"
  )
    .bind(workoutId, user.id)
    .first();

  if (!workout) {
    return c.json({ error: "Workout not found" }, 404);
  }

  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  // Get latest evaluation
  const latestEvaluation = await c.env.DB.prepare(
    "SELECT * FROM user_evaluations WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
  )
    .bind(user.id)
    .first();

  // Generate new workout plan
  const workouts = await generateWorkoutPlan(profile, c.env, latestEvaluation);
  const newWorkout = workouts.find((w: any) => w.type === workout.workout_type);
  
  if (!newWorkout) {
    return c.json({ error: "Could not generate replacement workout" }, 500);
  }

  // Update the workout
  await c.env.DB.prepare(
    "UPDATE workouts SET exercises = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
  )
    .bind(JSON.stringify(newWorkout.exercises), workoutId)
    .run();

  // Fetch updated workout
  const updatedWorkout = await c.env.DB.prepare(
    "SELECT * FROM workouts WHERE id = ?"
  )
    .bind(workoutId)
    .first();

  // Don't generate images automatically - they'll be generated on-demand
  
  return c.json({
    success: true,
    workout: {
      ...updatedWorkout,
      exercises: JSON.parse(updatedWorkout!.exercises as string)
    }
  });
});

// Generate image for a single exercise on-demand
app.post("/api/workouts/:workoutId/exercises/:exerciseIndex/generate-image", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const workoutId = c.req.param("workoutId");
  const exerciseIndex = parseInt(c.req.param("exerciseIndex"));

  const workout = await c.env.DB.prepare(
    "SELECT * FROM workouts WHERE id = ? AND user_id = ?"
  )
    .bind(workoutId, user.id)
    .first();

  if (!workout) {
    return c.json({ error: "Workout not found" }, 404);
  }

  const exercises = JSON.parse(workout.exercises as string);
  
  if (exerciseIndex < 0 || exerciseIndex >= exercises.length) {
    return c.json({ error: "Invalid exercise index" }, 400);
  }

  const exercise = exercises[exerciseIndex];
  
  // Check if already has image
  if (exercise.image_url) {
    return c.json({ 
      success: true,
      image_url: exercise.image_url 
    });
  }

  console.log(`[SINGLE] Gerando imagem para exercício ${exerciseIndex} do treino ${workoutId}: ${exercise.name}`);

  const openaiKey = c.env.API_KEI_OPENAI;
  if (!openaiKey) {
    return c.json({ error: "Chave OpenAI não configurada" }, 500);
  }

  const openai = new OpenAI({ apiKey: openaiKey });

  try {
    console.log(`[SINGLE] 🏋️ Gerando imagem para: ${exercise.name}`);
    
    const imagePrompt = `Professional 3D fitness anatomy illustration: person doing ${exercise.name} exercise. Targeted muscles highlighted in bright red glow. Clean white studio background. Ultra-realistic 3D medical rendering showing proper form and technique.`;

    const response = await openai.images.generate({
      model: "dall-e-3",
      prompt: imagePrompt,
      n: 1,
      size: "1024x1024",
      quality: "standard",
      style: "natural",
    });

    if (response.data && response.data.length > 0 && response.data[0].url) {
      console.log(`[SINGLE] ✓ Imagem gerada com OpenAI DALL-E 3`);
      
      // Download the image from OpenAI URL
      const imageResponse = await fetch(response.data[0].url);
      const imageBuffer = await imageResponse.arrayBuffer();
      
      const key = `exercise-images/workout-${workoutId}-ex-${exerciseIndex}-${Date.now()}.png`;
      
      await c.env.R2_BUCKET.put(key, imageBuffer, {
        httpMetadata: {
          contentType: "image/png",
        },
      });

      exercise.image_url = `/api/photos/${key}`;
      console.log(`[SINGLE] ✅ Imagem salva: ${exercise.name}`);
      
      // Update workout with new image URL
      await c.env.DB.prepare(
        "UPDATE workouts SET exercises = ? WHERE id = ?"
      )
        .bind(JSON.stringify(exercises), workoutId)
        .run();

      console.log(`[SINGLE] ✅ Treino ${workoutId} atualizado`);

      return c.json({
        success: true,
        image_url: exercise.image_url
      });
    }
    
    return c.json({ error: "Falha ao gerar imagem" }, 500);
  } catch (error: any) {
    console.error(`[SINGLE] ❌ Erro ao gerar imagem para ${exercise.name}:`, error.message);
    return c.json({ 
      error: error.message || "Erro ao gerar imagem" 
    }, 500);
  }
});

// Delete workouts for current week
app.delete("/api/workouts/current", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const profile = await c.env.DB.prepare(
    "SELECT created_at FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  const currentWeek = Math.floor((Date.now() - new Date(profile.created_at as string).getTime()) / (14 * 24 * 60 * 60 * 1000)) + 1;

  // Delete auto-generated workouts
  await c.env.DB.prepare(
    "DELETE FROM workouts WHERE user_id = ? AND week_number = ?"
  )
    .bind(user.id, currentWeek)
    .run();

  // Delete custom workouts
  const { results: customWorkouts } = await c.env.DB.prepare(
    "SELECT id FROM custom_workouts WHERE user_id = ?"
  )
    .bind(user.id)
    .all();

  for (const workout of customWorkouts) {
    await c.env.DB.prepare(
      "DELETE FROM custom_exercises WHERE workout_id = ?"
    )
      .bind(workout.id)
      .run();
  }

  await c.env.DB.prepare(
    "DELETE FROM custom_workouts WHERE user_id = ?"
  )
    .bind(user.id)
    .run();

  return c.json({ success: true });
});

// Body projection endpoint - REMOVED (no longer needed)
// Evaluations replaced body projections

// Legacy endpoint kept for backwards compatibility
app.post("/api/body-projection/generate", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const body = await c.req.json();
  const months = body.months || 3; // Default to 3 months
  const weeks = Math.round(months * 4.33); // Convert months to weeks
  
  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  // Check if user has uploaded a photo for projection
  const projectionPhotoUrl: string | null = profile.projection_photo_url ? String(profile.projection_photo_url) : null;
  if (!projectionPhotoUrl) {
    return c.json({ 
      error: "Por favor, faça upload da sua foto primeiro na seção 'ANTES'." 
    }, 400);
  }

  try {
    // Use OpenAI API key from environment
    const openaiKey = c.env.API_KEI_OPENAI;
    
    if (!openaiKey || openaiKey.trim() === "") {
      return c.json({ 
        error: "Chave OpenAI não configurada no sistema. Entre em contato com o administrador." 
      }, 400);
    }

    console.log(`Gerando projeção com OpenAI para usuário ${user.id}, objetivo: ${profile.goal}, período: ${months} meses`);

    const openai = new OpenAI({ apiKey: openaiKey });

    const transformationPrompt = `Magazine cover photo of athletic person in sportswear showing ${profile.goal === 'muscle_gain' ? 'muscular definition and lean muscle development' : profile.goal === 'weight_loss' ? 'lean athletic physique' : 'toned athletic body'}. Professional gym photography with clean lighting. Full body shot. Photorealistic.`;

    console.log(`Gerando imagem de projeção...`);
    
    const response = await openai.images.generate({
      model: "dall-e-3",
      prompt: transformationPrompt,
      n: 1,
      size: "1024x1024",
      quality: "standard",
      style: "natural",
    });

    if (!response.data || response.data.length === 0 || !response.data[0].url) {
      throw new Error("OpenAI não retornou imagem");
    }

    console.log("Imagem gerada com OpenAI DALL-E 3");
    
    // Download the image from OpenAI URL
    const imageResponse = await fetch(response.data[0].url);
    const imageBuffer = await imageResponse.arrayBuffer();

    console.log("Imagem baixada do OpenAI");

    const editedImageKey = `projections/${user.id}/${Date.now()}-projection.png`;
    
    await c.env.R2_BUCKET.put(editedImageKey, imageBuffer, {
      httpMetadata: {
        contentType: "image/png",
      },
    });

    const imageUrl = `/api/photos/${editedImageKey}`;
    
    // Store in database
    await c.env.DB.prepare(
      `INSERT INTO body_projections (user_id, projection_weeks, projection_image_url)
       VALUES (?, ?, ?)`
    )
      .bind(user.id, weeks, imageUrl)
      .run();

    console.log(`Projeção gerada com sucesso: ${imageUrl}`);

    return c.json({ 
      imageUrl,
      projectionWeeks: weeks,
      projectionMonths: months,
      message: `Assim você pode ficar em ${months} ${months === 1 ? 'mês' : 'meses'}!`
    });
  } catch (error: any) {
    console.error("Erro ao gerar projeção:", error);
    console.error("Stack:", error.stack);
    
    let errorMessage = "Falha ao gerar projeção";
    
    // Handle specific OpenAI error types
    if (error.status === 401 || error.message?.includes('API key')) {
      errorMessage = "Chave OpenAI inválida ou expirada. Entre em contato com o administrador.";
    } else if (error.message?.includes('quota') || error.message?.includes('rate_limit')) {
      errorMessage = "Limite de uso do OpenAI atingido. Entre em contato com o administrador.";
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    return c.json({ 
      error: errorMessage
    }, 500);
  }
});

app.get("/api/body-projection/latest", authMiddleware, async (c) => {
  const user = c.get("user")!;
  
  const projection = await c.env.DB.prepare(
    "SELECT * FROM body_projections WHERE user_id = ? ORDER BY created_at DESC LIMIT 1"
  )
    .bind(user.id)
    .first();

  return c.json(projection);
});

// Custom workout generation endpoint
app.post("/api/custom-workouts/generate", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json();
  const { day_of_week, muscle_group, goal } = body;

  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  if (!profile) {
    return c.json({ error: "Profile not found" }, 400);
  }

  // Delete existing workout for this day if exists
  const existing = await c.env.DB.prepare(
    "SELECT id FROM custom_workouts WHERE user_id = ? AND day_of_week = ?"
  )
    .bind(user.id, day_of_week)
    .first();

  if (existing) {
    await c.env.DB.prepare(
      "DELETE FROM custom_exercises WHERE workout_id = ?"
    )
      .bind(existing.id)
      .run();

    await c.env.DB.prepare(
      "DELETE FROM custom_workouts WHERE id = ?"
    )
      .bind(existing.id)
      .run();
  }

  // Create new workout
  const workoutResult = await c.env.DB.prepare(
    "INSERT INTO custom_workouts (user_id, day_of_week, muscle_group, goal) VALUES (?, ?, ?, ?)"
  )
    .bind(user.id, day_of_week, muscle_group, goal)
    .run();

  const workoutId = workoutResult.meta.last_row_id;

  // Generate exercises using OpenAI
  let exercises;
  try {
    exercises = await generateCustomExercises(
      muscle_group,
      goal,
      profile.fitness_level as string,
      c.env,
      profile.openai_api_key as string | null
    );
  } catch (error: any) {
    return c.json({ error: error.message || "Failed to generate exercises" }, 400);
  }

  // Insert exercises and generate images
  const exerciseIds = [];
  for (const exercise of exercises) {
    const result = await c.env.DB.prepare(
      `INSERT INTO custom_exercises 
       (workout_id, name, sets, reps, rest_seconds, difficulty, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        workoutId,
        exercise.name,
        exercise.sets,
        exercise.reps,
        exercise.rest_seconds,
        exercise.difficulty,
        null // Image will be generated asynchronously
      )
      .run();

    exerciseIds.push(result.meta.last_row_id);
  }

  // Generate images asynchronously (don't wait)
  generateExerciseImages(exerciseIds, exercises, c.env, profile.openai_api_key as string | null);

  // Fetch and return the complete workout
  const workout = await c.env.DB.prepare(
    "SELECT * FROM custom_workouts WHERE id = ?"
  )
    .bind(workoutId)
    .first();

  const { results: exerciseResults } = await c.env.DB.prepare(
    "SELECT * FROM custom_exercises WHERE workout_id = ?"
  )
    .bind(workoutId)
    .all();

  return c.json({
    ...workout,
    exercises: exerciseResults,
  });
});

// Delete exercise and replace with new one
app.delete("/api/custom-workouts/:workoutId/exercises/:exerciseId", authMiddleware, async (c) => {
  const user = c.get("user")!;
  const workoutId = c.req.param("workoutId");
  const exerciseId = c.req.param("exerciseId");

  const profile = await c.env.DB.prepare(
    "SELECT * FROM user_profiles WHERE user_id = ?"
  )
    .bind(user.id)
    .first();

  // Get workout details
  const workout = await c.env.DB.prepare(
    "SELECT * FROM custom_workouts WHERE id = ? AND user_id = ?"
  )
    .bind(workoutId, user.id)
    .first();

  if (!workout) {
    return c.json({ error: "Workout not found" }, 404);
  }

  // Get existing exercises to avoid duplicates
  const { results: existingExercises } = await c.env.DB.prepare(
    "SELECT name FROM custom_exercises WHERE workout_id = ? AND id != ?"
  )
    .bind(workoutId, exerciseId)
    .all();

  const existingNames = existingExercises.map((e: any) => e.name);

  // Delete the exercise
  await c.env.DB.prepare(
    "DELETE FROM custom_exercises WHERE id = ? AND workout_id = ?"
  )
    .bind(exerciseId, workoutId)
    .run();

  // Generate a new exercise
  let newExercises;
  try {
    newExercises = await generateCustomExercises(
      workout.muscle_group as string,
      workout.goal as string,
      profile?.fitness_level as string || "intermediate",
      c.env,
      profile?.openai_api_key as string | null,
      1,
      existingNames
    );
  } catch (error: any) {
    return c.json({ error: error.message || "Failed to generate replacement exercise" }, 400);
  }

  if (newExercises.length > 0) {
    const exercise = newExercises[0];
    const result = await c.env.DB.prepare(
      `INSERT INTO custom_exercises 
       (workout_id, name, sets, reps, rest_seconds, difficulty, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        workoutId,
        exercise.name,
        exercise.sets,
        exercise.reps,
        exercise.rest_seconds,
        exercise.difficulty,
        null
      )
      .run();

    // Generate image asynchronously
    generateExerciseImages([result.meta.last_row_id], [exercise], c.env, profile?.openai_api_key as string | null);
  }

  // Return updated workout
  const { results: updatedExercises } = await c.env.DB.prepare(
    "SELECT * FROM custom_exercises WHERE workout_id = ?"
  )
    .bind(workoutId)
    .all();

  return c.json({
    ...workout,
    exercises: updatedExercises,
  });
});

async function generateCustomExercises(
  muscleGroup: string,
  goal: string,
  fitnessLevel: string,
  env: Env,
  _userApiKey: string | null,
  count: number = 5,
  excludeNames: string[] = []
): Promise<any[]> {
  const openaiKey = env.API_KEI_OPENAI;
  if (!openaiKey) {
    console.error("OpenAI API key not configured");
    throw new Error("Chave OpenAI não configurada no sistema.");
  }

  const muscleGroupMap: Record<string, string> = {
    peito: "chest",
    costas: "back",
    pernas: "legs",
    ombros: "shoulders",
    bracos: "arms",
    abdomen: "abs",
    corpo_inteiro: "full body",
  };

  const goalMap: Record<string, string> = {
    emagrecimento: "weight loss with high-intensity exercises",
    definicao: "muscle definition with moderate weight and higher reps",
    hipertrofia: "muscle hypertrophy with heavy weight and lower reps",
    condicionamento: "conditioning with functional movements",
  };

  const difficultyMap: Record<string, string> = {
    beginner: "iniciante",
    intermediate: "intermediario",
    advanced: "avancado",
  };

  const prompt = `Generate ${count} unique ${muscleGroupMap[muscleGroup]} exercises for ${goalMap[goal]}.
Fitness level: ${fitnessLevel}.
${excludeNames.length > 0 ? `Do NOT include these exercises: ${excludeNames.join(", ")}` : ""}

For each exercise, provide:
- name: Exercise name in Portuguese
- sets: Number of sets (3-5)
- reps: Number of reps or duration (e.g., "10-12" or "30s")
- rest_seconds: Rest time between sets in seconds (30-120)
- difficulty: "${difficultyMap[fitnessLevel]}"

Return ONLY a valid JSON array with no additional text or markdown. Example format:
[
  {
    "name": "Supino Reto",
    "sets": 4,
    "reps": "8-10",
    "rest_seconds": 90,
    "difficulty": "intermediario"
  }
]`;

  try {
    const openai = new OpenAI({ apiKey: openaiKey });
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a professional fitness trainer. Return only valid JSON arrays with no markdown formatting." },
        { role: "user", content: prompt }
      ],
      temperature: 0.8,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0].message.content || "{}";
    const parsed = JSON.parse(content);
    const exercises = parsed.exercises || parsed;
    
    return Array.isArray(exercises) ? exercises : [];
  } catch (error) {
    console.error("Error generating exercises:", error);
    return [];
  }
}

async function generateExerciseImages(
  exerciseIds: number[],
  exercises: any[],
  env: Env,
  _userApiKey: string | null
) {
  console.log(`[CUSTOM IMAGES] Iniciando geração de ${exercises.length} imagens de exercícios customizados`);
  
  const openaiKey = env.API_KEI_OPENAI;
  if (!openaiKey) {
    console.log("[CUSTOM IMAGES] ❌ Chave OpenAI não configurada");
    return;
  }

  const openai = new OpenAI({ apiKey: openaiKey });

  for (let i = 0; i < exercises.length; i++) {
    const exerciseId = exerciseIds[i];
    const exercise = exercises[i];

    console.log(`[CUSTOM IMAGES] 🏋️ Gerando imagem para exercício ${exerciseId}: ${exercise.name}`);

    try {
      const imagePrompt = `Professional 3D fitness anatomy illustration: person doing ${exercise.name} exercise. Targeted muscles highlighted in bright red glow. Clean white studio background. Ultra-realistic 3D medical rendering showing proper form and technique.`;

      console.log(`[CUSTOM IMAGES] 🎨 Chamando OpenAI DALL-E 3 para exercício ${exerciseId}...`);
      const response = await openai.images.generate({
        model: "dall-e-3",
        prompt: imagePrompt,
        n: 1,
        size: "1024x1024",
        quality: "standard",
        style: "natural",
      });

      if (response.data && response.data.length > 0 && response.data[0].url) {
        console.log(`[CUSTOM IMAGES] ✓ Imagem gerada com OpenAI DALL-E 3`);
        
        // Download the image from OpenAI URL
        const imageResponse = await fetch(response.data[0].url);
        const imageBuffer = await imageResponse.arrayBuffer();
        
        const key = `exercise-images/${exerciseId}-${Date.now()}.png`;
        
        console.log(`[CUSTOM IMAGES] 💾 Salvando em R2: ${key}`);
        await env.R2_BUCKET.put(key, imageBuffer, {
          httpMetadata: {
            contentType: "image/png",
          },
        });

        // Update exercise with image URL
        await env.DB.prepare(
          "UPDATE custom_exercises SET image_url = ? WHERE id = ?"
        )
          .bind(`/api/photos/${key}`, exerciseId)
          .run();
        
        console.log(`[CUSTOM IMAGES] ✅ Imagem salva e banco atualizado para exercício ${exerciseId}`);
      }
    } catch (error: any) {
      console.error(`[CUSTOM IMAGES] ❌ Erro ao gerar imagem para exercício ${exerciseId}:`, error.message || error);
      // Continue with other exercises even if one fails
    }
    
    // Add delay between generations to avoid rate limits
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log(`[CUSTOM IMAGES] 🎉 Processo de geração de imagens customizadas concluído`);
}

// Helper function to randomly select exercises
function selectRandomExercises(exercises: any[], count: number): any[] {
  const shuffled = [...exercises].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

async function generateWorkoutPlan(profile: any, env: Env, evaluation: any = null) {
  const { fitness_level } = profile;
  const intensity = fitness_level === "beginner" ? 3 : fitness_level === "intermediate" ? 4 : 5;

  // If we have an evaluation with AI analysis, use it to generate personalized workouts
  if (evaluation && evaluation.ai_analysis) {
    return await generateAIPersonalizedWorkouts(profile, evaluation, env, intensity);
  }

  // Otherwise, use the standard workout template
  return generateStandardWorkouts(profile, intensity);
}

async function generateAIPersonalizedWorkouts(profile: any, evaluation: any, env: Env, intensity: number) {
  const openaiKey = env.API_KEI_OPENAI;
  if (!openaiKey) {
    console.error("OpenAI key not configured, falling back to standard workouts");
    return generateStandardWorkouts(profile, intensity);
  }

  const openai = new OpenAI({ apiKey: openaiKey });

  const goalLabels: Record<string, string> = {
    definition: "definição muscular",
    muscle_gain: "ganho de massa muscular",
    weight_loss: "perda de peso e emagrecimento",
  };

  const fitnessLabels: Record<string, string> = {
    beginner: "iniciante",
    intermediate: "intermediário",
    advanced: "avançado",
  };

  const prompt = `Você é um personal trainer expert. Com base na seguinte análise física e perfil do usuário, crie um plano de treino quinzenal (14 dias) personalizado.

PERFIL DO USUÁRIO:
- Objetivo: ${goalLabels[profile.goal as string]}
- Nível: ${fitnessLabels[profile.fitness_level as string]}
- Idade: ${profile.age} anos
- Peso: ${profile.weight} kg
- Altura: ${profile.height} cm

ANÁLISE FÍSICA DA IA:
${evaluation.ai_analysis}

INSTRUÇÕES:
Crie um plano de 14 dias com os seguintes tipos de treino distribuídos estrategicamente:
- Treino de Força A (peito, ombros, tríceps)
- Treino de Força B (costas, bíceps, antebraços)
- Treino de Força C (pernas e glúteos)
- Cardio Intenso (HIIT para queima de gordura)
- Treino Funcional (exercícios compostos)
- Avaliação de Performance (dias 7 e 14)

Para cada dia, forneça:
1. Nome do dia (formato: "Dia X - Dia da semana")
2. Tipo de treino
3. Lista de 5 exercícios específicos com:
   - name: nome do exercício em português
   - sets: número de séries (baseado no nível: ${intensity})
   - reps: repetições ou tempo
   - rest: tempo de descanso em segundos

IMPORTANTE: 
- Personalize os exercícios com base nas recomendações da análise física
- Considere pontos fortes e áreas de melhoria identificadas
- Adapte intensidade ao nível de condicionamento
- Use exercícios apropriados para o objetivo

Retorne APENAS um JSON válido sem markdown. Formato:
{
  "workouts": [
    {
      "day": "Dia 1 - Segunda",
      "type": "Treino de Força A",
      "exercises": [
        {"name": "Supino Reto", "sets": 4, "reps": "8-12", "rest": 90},
        ...
      ]
    },
    ...
  ]
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Você é um personal trainer profissional. Retorne apenas JSON válido sem markdown." },
        { role: "user", content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 4000,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0].message.content || "{}";
    const parsed = JSON.parse(content);
    const workouts = parsed.workouts || [];
    
    if (workouts.length === 14) {
      return workouts.map((w: any) => ({
        day: w.day,
        type: w.type,
        exercises: w.exercises.map((ex: any) => ({
          name: ex.name,
          sets: ex.sets,
          reps: ex.reps,
          rest: ex.rest || 60,
          image_url: null
        }))
      }));
    }
  } catch (error) {
    console.error("Error generating AI workouts:", error);
  }

  // Fallback to standard workouts if AI generation fails
  return generateStandardWorkouts(profile, intensity);
}

function generateStandardWorkouts(_profile: any, intensity: number) {

  // Expanded exercise database with multiple options for each workout type
  const exerciseOptions = {
    "Treino de Força A": [
      { name: "Supino Reto", sets: intensity, reps: "8-12" },
      { name: "Supino Inclinado", sets: intensity, reps: "8-12" },
      { name: "Supino com Halteres", sets: intensity, reps: "10-12" },
      { name: "Desenvolvimento com Barra", sets: intensity, reps: "8-12" },
      { name: "Desenvolvimento com Halteres", sets: intensity, reps: "10-12" },
      { name: "Desenvolvimento Arnold", sets: intensity, reps: "8-12" },
      { name: "Elevação Lateral", sets: intensity, reps: "12-15" },
      { name: "Elevação Frontal", sets: intensity, reps: "12-15" },
      { name: "Crucifixo com Halteres", sets: intensity, reps: "10-12" },
      { name: "Tríceps Testa", sets: intensity, reps: "10-12" },
      { name: "Tríceps Pulley", sets: intensity, reps: "12-15" },
      { name: "Tríceps Francês", sets: intensity, reps: "10-12" },
      { name: "Mergulho no Banco", sets: intensity, reps: "10-15" },
      { name: "Crossover", sets: intensity, reps: "12-15" },
      { name: "Elevação Lateral Curvado", sets: intensity, reps: "12-15" },
    ],
    "Treino de Força B": [
      { name: "Puxada Frontal", sets: intensity, reps: "8-12" },
      { name: "Puxada Pegada Aberta", sets: intensity, reps: "8-12" },
      { name: "Puxada Triângulo", sets: intensity, reps: "10-12" },
      { name: "Remada Curvada", sets: intensity, reps: "8-12" },
      { name: "Remada Cavalinho", sets: intensity, reps: "10-12" },
      { name: "Remada Unilateral", sets: intensity, reps: "8-12" },
      { name: "Levantamento Terra", sets: intensity, reps: "6-10" },
      { name: "Rosca Direta", sets: intensity, reps: "10-12" },
      { name: "Rosca Alternada", sets: intensity, reps: "10-12" },
      { name: "Rosca Martelo", sets: intensity, reps: "12-15" },
      { name: "Rosca Concentrada", sets: intensity, reps: "10-12" },
      { name: "Rosca Scott", sets: intensity, reps: "10-12" },
      { name: "Pullover", sets: intensity, reps: "10-12" },
      { name: "Encolhimento", sets: intensity, reps: "12-15" },
      { name: "Crucifixo Invertido", sets: intensity, reps: "12-15" },
    ],
    "Treino de Força C": [
      { name: "Agachamento Livre", sets: intensity, reps: "10-15" },
      { name: "Agachamento Frontal", sets: intensity, reps: "8-12" },
      { name: "Hack Squat", sets: intensity, reps: "10-15" },
      { name: "Leg Press 45°", sets: intensity, reps: "12-15" },
      { name: "Leg Press Horizontal", sets: intensity, reps: "12-15" },
      { name: "Cadeira Extensora", sets: intensity, reps: "12-15" },
      { name: "Mesa Flexora", sets: intensity, reps: "12-15" },
      { name: "Stiff", sets: intensity, reps: "10-12" },
      { name: "Levantamento Terra Sumô", sets: intensity, reps: "8-10" },
      { name: "Afundo com Barra", sets: intensity, reps: "10-12" },
      { name: "Afundo Búlgaro", sets: intensity, reps: "10-12" },
      { name: "Cadeira Adutora", sets: intensity, reps: "12-15" },
      { name: "Cadeira Abdutora", sets: intensity, reps: "12-15" },
      { name: "Panturrilha em Pé", sets: intensity, reps: "15-20" },
      { name: "Panturrilha Sentado", sets: intensity, reps: "15-20" },
    ],
    "Cardio Intenso": [
      { name: "Burpees", sets: intensity, reps: "15-20" },
      { name: "Burpees com Salto", sets: intensity, reps: "12-15" },
      { name: "Mountain Climbers", sets: intensity, reps: "30-40" },
      { name: "Mountain Climbers Cruzado", sets: intensity, reps: "30-40" },
      { name: "Jump Squats", sets: intensity, reps: "15-20" },
      { name: "Squat Jumps 180°", sets: intensity, reps: "12-15" },
      { name: "High Knees", sets: intensity, reps: "60s" },
      { name: "Jumping Jacks", sets: intensity, reps: "60s" },
      { name: "Sprint Intervals", sets: intensity, reps: "30s sprint / 30s rest" },
      { name: "Box Jumps", sets: intensity, reps: "12-15" },
      { name: "Skaters", sets: intensity, reps: "20-30" },
      { name: "Tuck Jumps", sets: intensity, reps: "12-15" },
    ],
    "Treino Funcional": [
      { name: "Agachamento com Salto", sets: intensity, reps: "12-15" },
      { name: "Pistol Squat", sets: intensity, reps: "8-10 cada perna" },
      { name: "Flexões", sets: intensity, reps: "15-20" },
      { name: "Flexões Diamante", sets: intensity, reps: "12-15" },
      { name: "Flexões Declinadas", sets: intensity, reps: "12-15" },
      { name: "Afundo Alternado", sets: intensity, reps: "10 cada perna" },
      { name: "Afundo Búlgaro", sets: intensity, reps: "10 cada perna" },
      { name: "Afundo com Salto", sets: intensity, reps: "8-10 cada perna" },
      { name: "Prancha Lateral", sets: 3, reps: "30-45s cada lado" },
      { name: "Superman", sets: intensity, reps: "15-20" },
      { name: "Russian Twist", sets: intensity, reps: "20-30" },
      { name: "V-Ups", sets: intensity, reps: "12-15" },
      { name: "Bear Crawls", sets: intensity, reps: "30s" },
    ],
    "Avaliação de Performance": [
      { name: "Medição de Peso e Circunferências", sets: 1, reps: "Registrar" },
      { name: "Teste de Força Máxima", sets: 1, reps: "1RM em exercícios principais" },
      { name: "Teste de Resistência Cardiovascular", sets: 1, reps: "Cooper 12min ou similar" },
      { name: "Foto de Progresso", sets: 1, reps: "Frente, lado, costas" },
      { name: "Análise e Ajuste do Plano", sets: 1, reps: "Revisar objetivos" },
    ],
  };

  // Select 5 random exercises for each workout type (except Performance Evaluation)
  const exerciseDatabase: Record<string, any[]> = {};
  
  for (const [workoutType, exercises] of Object.entries(exerciseOptions)) {
    if (workoutType === "Avaliação de Performance") {
      exerciseDatabase[workoutType] = exercises;
    } else {
      exerciseDatabase[workoutType] = selectRandomExercises(exercises, 5);
    }
  }

  // Bi-weekly workout schedule (14 days) - Focused on strength training
  const biweeklySchedule = [
    // Week 1
    { day: "Dia 1 - Segunda", type: "Treino de Força A" },
    { day: "Dia 2 - Terça", type: "Treino de Força B" },
    { day: "Dia 3 - Quarta", type: "Treino de Força C" },
    { day: "Dia 4 - Quinta", type: "Cardio Intenso" },
    { day: "Dia 5 - Sexta", type: "Treino de Força A" },
    { day: "Dia 6 - Sábado", type: "Treino Funcional" },
    { day: "Dia 7 - Domingo", type: "Avaliação de Performance" },
    // Week 2
    { day: "Dia 8 - Segunda", type: "Treino de Força B" },
    { day: "Dia 9 - Terça", type: "Treino de Força C" },
    { day: "Dia 10 - Quarta", type: "Treino de Força A" },
    { day: "Dia 11 - Quinta", type: "Cardio Intenso" },
    { day: "Dia 12 - Sexta", type: "Treino de Força B" },
    { day: "Dia 13 - Sábado", type: "Treino Funcional" },
    { day: "Dia 14 - Domingo", type: "Avaliação de Performance" },
  ];

  return biweeklySchedule.map(schedule => ({
    day: schedule.day,
    type: schedule.type,
    exercises: exerciseDatabase[schedule.type as keyof typeof exerciseDatabase].map(ex => ({
      ...ex,
      image_url: null // Will be generated by AI
    })),
  }));
}

export default app;
