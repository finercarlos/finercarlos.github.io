/*
  ─────────────────────────────────────────────
  TUS DATOS — edita solo este archivo
  ─────────────────────────────────────────────
  · photo: pon tu foto en assets/ (cuadrada, ~600×600, .jpg)
           Si no hay foto se muestran tus iniciales cromadas.
  · url:   la dirección pública de la tarjeta, la que abre el QR.
           Déjala vacía mientras pruebas: se usa la dirección actual.
  · roles: puestos y estudios. icon → work · camera · study
  · contacts: botones de contacto. Tipos →
           email · phone · whatsapp · linkedin · instagram · web · github · x
           "short" es el texto bajo el botón; "label" el que va en el contacto.
  · Idiomas: los textos con { en, es, fr } salen en el idioma del visitante
           (español → es, francés → fr, cualquier otro → en).
           Los textos de botones y avisos están en i18n.js.
  · Salto de línea en un puesto: escribe \n donde quieras cortar.
  · cv:    el PDF y la vista previa de cada idioma (carpeta cv/).
*/
window.CARD = {
  name: "Carlos Caballero Panadero",
  firstName: "Carlos",
  lastName: "Caballero Panadero",
  photo: "assets/foto.jpg",
  url: "https://finercarlos.github.io/card/",

  // botón redondo junto a "Guardar contacto" y "CV" (bórralo para quitarlo)
  pinned: { type: "linkedin", value: "https://www.linkedin.com/in/finercarlos/", label: "LinkedIn" },

  // mensaje que aparece ya escrito al abrir WhatsApp desde la tarjeta
  whatsappText: {
    en: "Hi Carlos! I got your contact from your card.",
    es: "¡Hola Carlos! Tengo tu contacto gracias a tu tarjeta.",
    fr: "Bonjour Carlos ! J’ai trouvé votre contact sur votre carte."
  },

  // CV: si vacío, desaparece el botón. Para francés, si no hay, se usa el inglés.
  cv: {
    en: { pdf: "cv/carlos-caballero-cv-en.pdf", preview: "cv/carlos-caballero-cv-en.webp" },
    es: { pdf: "cv/carlos-caballero-cv-es.pdf", preview: "cv/carlos-caballero-cv-es.webp" },
    fr: { pdf: "cv/carlos-caballero-cv-fr.pdf", preview: "cv/carlos-caballero-cv-fr.webp" }
  },

  roles: [
    {
      icon: "work",
      title: {
        en: "Digital Marketing & AI Content Specialist",
        es: "Especialista en Marketing Digital +\nContenido con IA",
        fr: "Spécialiste Marketing Digital et Contenu IA"
      },
      orgs: [{ name: "AbroadLink Translations", url: "https://abroadlink.com/" }]
    },
    {
      icon: "camera",
      title: {
        en: "Content Creation, Photography & Streaming",
        es: "Creación de contenido, fotografía y streaming",
        fr: "Création de contenu, photographie et streaming"
      },
      // via: true → se une con "a través de" (via / via) en vez de "+"
      orgs: [
        { name: "Deportes UGR", url: "https://deportes.ugr.es/" },
        { name: "Ebone", url: "https://www.ebone.es/", via: true }
      ]
    },
    {
      icon: "study",
      title: {
        en: "Master's Student in Digital Marketing",
        es: "Estudiante del Máster en Marketing Digital",
        fr: "Étudiant en Master de Marketing Digital"
      },
      orgs: [
        { name: "ESIC University", url: "https://www.esic.edu/" },
        { name: "EIG Education", url: "https://esgerencia.com/" }
      ]
    }
  ],

  contacts: [
    { type: "email", value: "carlos.caballeropanadero@gmail.com", short: { en: "Email", es: "Email", fr: "E-mail" } },
    { type: "phone", value: "+34 608 54 41 36", short: { en: "Call", es: "Llamar", fr: "Appeler" } },
    { type: "whatsapp", value: "+34 608 54 41 36", short: "WhatsApp" },
    { type: "instagram", value: "https://instagram.com/workfiner", short: "Instagram", label: "@workfiner" }
  ]
};
