
// =====================================
// CONFIGURACIÓN DE DISPENSADOR IoT
// =====================================

const servidorMQTT = "wss://broker.mqtty.com:8884/mqtt";

const usuarioMQTT = "web_iot";
const contrasenaMQTT = "75dp--sockflzur2";

// =====================================
// CONEXIÓN CON EL BROKER MQTT
// =====================================

const clienteMQTT = mqtt.connect(servidorMQTT, {
   /* clientId: "web-dispensador-iot", con este código todos los clientID tienen el mismo nombre*/
    clientId: "web-dispensador-iot-" + Math.random().toString(16).slice(2, 8),/*nombre dinámico para evitar conflictos*/
    username: usuarioMQTT,
    password: contrasenaMQTT,
    reconnectPeriod: 5000
});

// VARIABLES GLOBALES
let basculaDisponible = false;
let esp32Disponible = false;

// =====================================
// EVENTOS DE CONEXIÓN
// =====================================

clienteMQTT.on("connect", function () {
    console.log("Conectado correctamente a mqtty");

     // La web está conectada al broker
    const estadoWeb = document.getElementById("estadoWeb");
    estadoWeb.textContent = "OK";
    estadoWeb.style.color = "#27845b";

    // Al conectar, esperamos a recibir los estados actuales
    esp32Disponible = false;
    basculaDisponible = false;

    actualizarEstadosSistema();

    // Suscribirse a los temas del dispensador
   // clienteMQTT.subscribe("dispensador/#", function (error) { --> con dispensador/# nos suscribimos a todos los temas tras 'dispensador' 
    clienteMQTT.subscribe(
        ["dispensador/respuesta", "dispensador/estado"],
        function (error) {
            if (error) {
                console.error("Error al suscribirse:", error);
            } else {
                console.log("Suscripción a los temas del dispensador realizada");
                
                // Solicitar al ESP32 que consulte el estado de la báscula
                clienteMQTT.publish("dispensador/comando", "CONSULTAR_ESTADO");
                console.log("Solicitud de actualización del estado enviada");

             // Solicitar el peso inmediatamente --> solo para pruebas
           // solicitarPeso();

            // Consultar el peso cada 5 segundos. Solo para pruebas.
           /* if (intervaloConsultaPeso !== null) {
                clearInterval(intervaloConsultaPeso);
            }*/

            //intervaloConsultaPeso = setInterval(solicitarPeso, 5000); //solicita el peso cada 5 segundos. Solo pruebas
            }
        }
    );
});//fin de clienteMQTT.on("connect"...

clienteMQTT.on("reconnect", function () {
    console.log("Intentando reconectar con mqtty...");

    const estadoWeb = document.getElementById("estadoWeb");
    estadoWeb.textContent = "Reconectando";
    estadoWeb.style.color = "#d99a24";
});

clienteMQTT.on("offline", function () {
    console.log("Conexión MQTT desconectada");

    const estadoWeb = document.getElementById("estadoWeb");
    estadoWeb.textContent = "DESCONECTADA";
    estadoWeb.style.color = "#d9534f";

     // Sin conexión MQTT no podemos confirmar los estados del dispositivo
    esp32Disponible = false;
    basculaDisponible = false;

    actualizarEstadosSistema();

    if (intervaloConsultaPeso !== null) {
    clearInterval(intervaloConsultaPeso);
    intervaloConsultaPeso = null;
    }
});

clienteMQTT.on("error", function (error) {
    console.error("Error MQTT:", error);
});


// =====================================
// RECEPCIÓN DE MENSAJES MQTT
// =====================================

clienteMQTT.on("message", function (topic, payload) {

    const mensaje = payload.toString();

    console.log("Mensaje recibido:");
    console.log("Tema:", topic);
    console.log("Contenido:", mensaje);

    // Comprobar el estado de la báscula
    if (topic === "dispensador/estado") {
        if (mensaje === "ESP32_CONECTADO") {//comprueba que el ESP32 esté conectado
            esp32Disponible = true;
            console.log("ESP32 conectado"); 
        } else if (mensaje === "ESP32_DESCONECTADO") {//comprueba si el ESP32 se ha desconectado
            esp32Disponible = false;
            basculaDisponible = false;
            console.log("ESP32 desconectado");
        
        } else if (mensaje === "BASCULA_LISTA") {//comprueba que la báscula esté lista
            basculaDisponible = true;
            console.log("Báscula disponible");

        } else if (mensaje === "BASCULA_ERROR") {
            basculaDisponible = false;
            console.log("ERROR: Báscula no disponible");
        }

        actualizarEstadosSistema();
    }

// Comprobar las respuestas del dispensador
    else if (topic === "dispensador/respuesta") {

        // Comprobar si la dispensacion ha terminado
        if (mensaje === "DISPENSACION_COMPLETADA") {

            document.getElementById("resultadoDispensacion").textContent =
                "Dispensacion completada correctamente";

        } else {

            // Comprobar si el mensaje contiene un peso
            const peso = Number(mensaje);

            if (Number.isFinite(peso)) {

                document.getElementById("valorPeso").textContent =
                    peso.toFixed(1);

                console.log("Peso actualizado:", peso, "gramos");
            }
        }
    }

});

 // =====================================
 // CONSULTA AUTOMÁTICA DEL PESO
 // =====================================

let intervaloConsultaPeso = null;

function solicitarPeso() {

    if (clienteMQTT.connected) {

        clienteMQTT.publish(
            "dispensador/comando",
            "CONSULTAR_PESO",
            function (error) {

                if (error) {
                    console.error("Error al solicitar el peso:", error);
                } else {
                    console.log("Solicitud de peso enviada");
                }

            }
        );

    }
}
//Actualiza el botón de dispensar de desabilitado a habilitado según estén disponibles báscula y ESP32
//es decir, solo cuando ambas son true
function actualizarEstadoBoton() {

    const boton = document.getElementById("botonDispensar");

    boton.disabled = !(esp32Disponible && basculaDisponible);
}

// Acción del botón para dispensar comida
document.getElementById("botonDispensar").addEventListener("click", function () {

    // Comprobar que el ESP32 y la báscula están disponibles
    if (esp32Disponible && basculaDisponible) {

        console.log("Enviando orden de dispensación...");

        // Enviar la orden al ESP32 mediante MQTT
        clienteMQTT.publish("dispensador/comando", "DISPENSAR");

        // Mostrar mensaje en la web
        document.getElementById("resultadoDispensacion").textContent =
            "Orden de dispensación enviada";

    }
});

function actualizarEstadosSistema() {

    const estadoESP32 = document.getElementById("estadoESP32");
    const estadoBascula = document.getElementById("estadoBascula");

    // Actualizar estado del ESP32
    if (esp32Disponible) {
        estadoESP32.textContent = "CONECTADO";
        estadoESP32.style.color = "#27845b";
    } else {
        estadoESP32.textContent = "DESCONECTADO";
        estadoESP32.style.color = "#d9534f";
    }

    // Actualizar estado de la báscula
    if (basculaDisponible) {
        estadoBascula.textContent = "LISTA";
        estadoBascula.style.color = "#27845b";
    } else {
        estadoBascula.textContent = "NO DISPONIBLE";
        estadoBascula.style.color = "#d9534f";
    }

    // Actualizar disponibilidad del botón
    actualizarEstadoBoton();
}


