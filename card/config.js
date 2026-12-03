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
*/
window.CARD = {
  name: "Carlos Caballero Panadero",
  firstName: "Carlos",
  lastName: "Caballero Panadero",
  photo: "assets/foto.jpg",
  url: "https://finercarlos.github.io/card/",

  // botón redondo de WhatsApp junto a "Save contact" (déjalo vacío para quitarlo)
  whatsapp: "+34 608 54 41 36",
  whatsappText: "Hi Carlos! I got your contact from your card.",

  roles: [
    {
      icon: "work",
      title: "Digital Marketing & AI Content Specialist",
      orgs: [{ name: "AbroadLink Translations", url: "https://abroadlink.com/" }]
    },
    {
      icon: "camera",
      title: "Content Creation, Photography & Streaming",
      orgs: [{ name: "Deportes UGR", url: "https://deportes.ugr.es/" }]
    },
    {
      icon: "study",
      title: "Master's Student in Digital Marketing",
      orgs: [
        { name: "ESIC University", url: "https://www.esic.edu/" },
        { name: "EIG Education", url: "https://esgerencia.com/" }
      ]
    }
  ],

  contacts: [
    { type: "email", value: "carlos.caballeropanadero@gmail.com", short: "Email" },
    { type: "phone", value: "+34 608 54 41 36", short: "Call" },
    { type: "linkedin", value: "https://www.linkedin.com/in/finercarlos/", short: "LinkedIn" },
    { type: "instagram", value: "https://instagram.com/workfiner", short: "Instagram", label: "@workfiner" }
  ]
};
