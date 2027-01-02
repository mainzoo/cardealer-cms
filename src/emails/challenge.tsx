import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

interface ChallengeEmailProps {
  code: string;
  preview: string;
  title: string;
  description: string;
  hint: string;
  footer: string;
}

/**
 * Plantilla del código OTP del reto 2FA.
 *
 * React Email exige estilos inline (no hay Tailwind configurado para correo).
 */
export function ChallengeEmail({
  code,
  preview,
  title,
  description,
  hint,
  footer,
}: ChallengeEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: "#f4f4f5",
          color: "#111111",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          margin: 0,
          padding: "32px 16px",
        }}
      >
        <Container
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e4e4e7",
            borderRadius: "16px",
            margin: "0 auto",
            maxWidth: "480px",
            padding: "32px",
          }}
        >
          <Heading style={{ fontSize: "22px", margin: "0 0 12px" }}>
            {title}
          </Heading>
          <Text
            style={{
              color: "#52525b",
              fontSize: "14px",
              lineHeight: "22px",
              margin: "0 0 24px",
            }}
          >
            {description}
          </Text>

          <Section
            style={{
              backgroundColor: "#f4f4f5",
              border: "1px solid #e4e4e7",
              borderRadius: "12px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <Text
              style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "32px",
                fontWeight: 700,
                letterSpacing: "8px",
                margin: 0,
              }}
            >
              {code}
            </Text>
          </Section>

          <Text
            style={{
              color: "#71717a",
              fontSize: "12px",
              lineHeight: "20px",
              margin: "24px 0 0",
            }}
          >
            {hint}
          </Text>

          <Hr style={{ borderColor: "#e4e4e7", margin: "24px 0 16px" }} />
          <Text style={{ color: "#a1a1aa", fontSize: "12px", margin: 0 }}>
            {footer}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
