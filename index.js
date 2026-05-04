
```javascript
import Anthropic from "@anthropic-ai/sdk";
import readline from "readline";

const client = new Anthropic();
const conversationHistory = [];
const medications = new Map();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function formatTime(date) {
  return date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function checkMedicationAlerts() {
  const now = new Date();
  let hasAlerts = false;

  medications.forEach((med, name) => {
    const nextTime = new Date(med.nextAlert);
    if (now >= nextTime && !med.alerted) {
      console.log(
        `\n⏰ ALERTA: Es hora de tomar ${med.name} (${med.dosage})`
      );
      console.log(
        `   Recordatorio: ${med.reminder || "Sin recordatorio adicional"}`
      );
      med.alerted = true;
      med.lastTaken = new Date();
      hasAlerts = true;

      // Schedule next alert
      const nextDate = new Date(med.nextAlert);
      nextDate.setHours(nextDate.getHours() + med.frequency);
      med.nextAlert = nextDate;
      med.alerted = false;
    }
  });

  return hasAlerts;
}

async function chat(userMessage) {
  conversationHistory.push({
    role: "user",
    content: userMessage,
  });

  const systemPrompt = `Eres un asistente de gestión de medicamentos amable y profesional. 
Ayudas a los usuarios a:
1. Registrar medicamentos con sus dosis y frecuencia
2. Establecer recordatorios de medicamentos
3. Rastrear el consumo de medicamentos
4. Proporcionar información sobre alertas de medicamentos

Información actual de medicamentos registrados:
${Array.from(medications.entries())
  .map(
    ([name, med]) =>
      `- ${med.name}: ${med.dosage}, cada ${med.frequency} horas, próxima toma: ${med.nextAlert.toLocaleString("es-ES")}`
  )
  .join("\n")}

Cuando el usuario quiera registrar un medicamento, pide:
- Nombre del medicamento
- Dosis
- Frecuencia (cada cuántas horas)
- Recordatorio adicional (opcional)

Sé conciso, empático y siempre prioriza la salud del usuario.`;

  try {
    const response = await client.messages.create({
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 1024,
      system: systemPrompt,
      messages: conversationHistory,
    });

    const assistantMessage = response.content[0].text;

    conversationHistory.push({
      role: "assistant",
      content: assistantMessage,
    });

    // Parse user intent for medication management
    const lowerMessage = userMessage.toLowerCase();

    if (
      lowerMessage.includes("registrar") ||
      lowerMessage.includes("agregar") ||
      lowerMessage.includes("nuevo medicamento")
    ) {
      // Extract medication info from conversation
      const nameMatch = userMessage.match(
        /medicamento[:\s]+([a-záéíóúñ\s]+?)(?:,|dosis|cada|$)/i
      );
      const dosageMatch = userMessage.match(
        /dosis[:\s]+([0-9]+\s*mg|[0-9.]+\s*ml|[a-z0-9\s]+?)(?:,|cada|$)/i
      );
      const frequencyMatch = userMessage.match(
        /cada\s+([0-9]+)\s*horas?/i
      );

      if (nameMatch && dosageMatch && frequencyMatch) {
        const medName = nameMatch[1].trim();
        const medDosage = dosageMatch[1].trim();
        const medFrequency = parseInt(frequencyMatch[1]);

        if (!medications.has(medName.toLowerCase())) {
          const nextAlert = new Date();
          nextAlert.setHours(nextAlert.getHours() + 1);

          medications.set(medName.toLowerCase(), {
            name: medName,
            dosage: medDosage,
            frequency: medFrequency,
            nextAlert: nextAlert,
            alerted: false,
            lastTaken: null,
            reminder: userMessage.match(/recordatorio[:\s]+([^,]+)/i)?.[1] || "",
          });

          console.log(
            `✅ Medicamento "${medName}" registrado exitosamente`
          );
        }
      }
    }

    if (lowerMessage.includes("listar") || lowerMessage.includes("mis medicamentos")) {
      if (medications.size > 0) {
        console.log("\n📋 Medicamentos registrados:");
        medications.forEach((med) => {
          const nextTime = med.nextAlert.toLocaleTimeString("es-ES", {
            hour: "2-digit",
            minute: "2-digit",
          });
          console.log(
            `  • ${med.name}: ${med.dosage} cada ${med.frequency} horas`
          );
          console.log(`    Próxima toma: ${nextTime}`);
        });
        console.log();
      }
    }

    return assistantMessage;
  } catch (error) {
    console.error("Error en la API:", error);
    return "Lo siento, ocurrió un error. Por favor intenta de nuevo.";
  }
}

async function main() {
  console.log("