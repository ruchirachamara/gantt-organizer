FROM ubuntu:22.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates git jq unzip openjdk-17-jre-headless \
    libicu70 libssl3 sudo gnupg lsb-release apt-transport-https \
    && mkdir -p /etc/apt/keyrings \
    && curl -sLS https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor > /etc/apt/keyrings/microsoft.gpg \
    && echo "deb [arch=arm64 signed-by=/etc/apt/keyrings/microsoft.gpg] https://packages.microsoft.com/repos/azure-cli/ jammy main" \
       > /etc/apt/sources.list.d/azure-cli.list \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get update \
    && apt-get install -y azure-cli nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -s /bin/bash azp
WORKDIR /azp
RUN curl -fsSL https://download.agent.dev.azure.com/agent/3.248.0/vsts-agent-linux-arm64-3.248.0.tar.gz -o agent.tgz \
 && mkdir agent && tar xzf agent.tgz -C agent && rm agent.tgz \
 && chown -R azp:azp /azp
COPY start.sh .
RUN chmod +x start.sh && chown azp:azp start.sh
USER azp
CMD ["./start.sh"]
