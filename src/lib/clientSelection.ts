// A CRM record is not an authenticated portal user. Keep the two identities separate.
export function projectClientSelection(value: string) {
  return {
    client_record_id: value.startsWith("record:") ? value.slice(7) : null,
    client_id: value.startsWith("portal:") ? value.slice(7) : null,
  };
}

export function clientRecordOption(client: { id: string; name: string; email: string | null }) {
  return { value: "record:" + client.id, label: client.name, description: client.email ?? undefined };
}
