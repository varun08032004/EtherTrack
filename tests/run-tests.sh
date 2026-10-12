#!/bin/bash
# Test Runner Script for EtherTrack Comprehensive Test Suite

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Check if required tools are installed
check_dependencies() {
    print_header "Checking Dependencies"
    
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed"
        exit 1
    fi
    
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed"
        exit 1
    fi
    
    if ! command -v npx &> /dev/null; then
        print_error "npx is not installed"
        exit 1
    fi
    
    print_success "All dependencies found"
}

# Install npm dependencies
install_deps() {
    print_header "Installing Dependencies"
    
    if [ ! -d "node_modules" ]; then
        npm install
    else
        print_info "Dependencies already installed, skipping..."
    fi
    
    print_success "Dependencies installed"
}

# Install Playwright browsers
install_browsers() {
    print_header "Installing Playwright Browsers"
    
    npx playwright install --with-deps chromium
    
    print_success "Browsers installed"
}

# Run database migrations
run_migrations() {
    print_header "Running Database Migrations"
    
    if [ -f "../ethertrack-backend/package.json" ]; then
        cd ../ethertrack-backend
        if npm run db:migrate 2>/dev/null; then
            print_success "Migrations completed"
        else
            print_warning "Migration script not found or failed, continuing..."
        fi
        cd "$SCRIPT_DIR"
    else
        print_warning "Backend not found, skipping migrations"
    fi
}

# Start backend server
start_backend() {
    print_header "Starting Backend Server"
    
    if [ -f "../ethertrack-backend/package.json" ]; then
        cd ../ethertrack-backend
        npm run start > /tmp/backend.log 2>&1 &
        BACKEND_PID=$!
        cd "$SCRIPT_DIR"
        
        # Wait for backend to be ready
        for i in {1..30}; do
            if curl -s http://localhost:5000/api/health > /dev/null 2>&1; then
                print_success "Backend started (PID: $BACKEND_PID)"
                return 0
            fi
            sleep 1
        done
        
        print_error "Backend failed to start"
        cat /tmp/backend.log
        exit 1
    else
        print_warning "Backend not found, assuming external backend"
    fi
}

# Start frontend server
start_frontend() {
    print_header "Starting Frontend Server"
    
    if [ -f "../ethertrack-frontend/package.json" ]; then
        cd ../ethertrack-frontend
        npm run build > /tmp/frontend-build.log 2>&1
        npx serve -s build -l 3000 > /tmp/frontend.log 2>&1 &
        FRONTEND_PID=$!
        cd "$SCRIPT_DIR"
        
        # Wait for frontend to be ready
        for i in {1..30}; do
            if curl -s http://localhost:3000 > /dev/null 2>&1; then
                print_success "Frontend started (PID: $FRONTEND_PID)"
                return 0
            fi
            sleep 1
        done
        
        print_error "Frontend failed to start"
        cat /tmp/frontend.log
        exit 1
    else
        print_warning "Frontend not found, assuming external frontend"
    fi
}

# Stop servers
stop_servers() {
    print_header "Stopping Servers"
    
    if [ ! -z "$BACKEND_PID" ]; then
        kill $BACKEND_PID 2>/dev/null || true
        print_info "Backend stopped"
    fi
    
    if [ ! -z "$FRONTEND_PID" ]; then
        kill $FRONTEND_PID 2>/dev/null || true
        print_info "Frontend stopped"
    fi
}

# Run API tests
run_api_tests() {
    print_header "Running API Integration Tests"
    
    if npm run test:api; then
        print_success "API tests passed"
        return 0
    else
        print_error "API tests failed"
        return 1
    fi
}

# Run security tests
run_security_tests() {
    print_header "Running Security & Penetration Tests"
    
    if npm run test:security; then
        print_success "Security tests passed"
        return 0
    else
        print_error "Security tests failed"
        return 1
    fi
}

# Run production readiness tests
run_prod_tests() {
    print_header "Running Production Readiness Tests"
    
    if npm run test:prod-readiness; then
        print_success "Production readiness tests passed"
        return 0
    else
        print_error "Production readiness tests failed"
        return 1
    fi
}

# Run E2E tests
run_e2e_tests() {
    print_header "Running End-to-End Tests (Playwright)"
    
    if npm run test:e2e; then
        print_success "E2E tests passed"
        return 0
    else
        print_error "E2E tests failed"
        return 1
    fi
}

# Generate summary report
generate_summary() {
    print_header "Test Suite Summary"
    
    echo "Test Results:"
    echo "============="
    
    if [ -f "test-results/api-junit.xml" ]; then
        echo -e "API Tests: ${GREEN}PASSED${NC}"
    else
        echo -e "API Tests: ${RED}FAILED${NC}"
    fi
    
    if [ -f "test-results/security-junit.xml" ]; then
        echo -e "Security Tests: ${GREEN}PASSED${NC}"
    else
        echo -e "Security Tests: ${RED}FAILED${NC}"
    fi
    
    if [ -f "test-results/prod-readiness-junit.xml" ]; then
        echo -e "Production Readiness Tests: ${GREEN}PASSED${NC}"
    else
        echo -e "Production Readiness Tests: ${RED}FAILED${NC}"
    fi
    
    if [ -d "test-results/playwright-report" ]; then
        echo -e "E2E Tests: ${GREEN}PASSED${NC}"
    else
        echo -e "E2E Tests: ${RED}FAILED${NC}"
    fi
    
    echo ""
    echo "Reports available at:"
    echo "  - Playwright: test-results/playwright-report/index.html"
    echo "  - API Coverage: test-results/coverage/api/index.html"
    echo "  - Security Coverage: test-results/coverage/security/index.html"
    echo "  - Prod Readiness Coverage: test-results/coverage/prod-readiness/index.html"
}

# Main execution
main() {
    print_header "EtherTrack Comprehensive Test Suite"
    
    # Parse arguments
    RUN_API=true
    RUN_SECURITY=true
    RUN_PROD=true
    RUN_E2E=true
    SKIP_INSTALL=false
    SKIP_SERVERS=false
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            --api-only)
                RUN_SECURITY=false
                RUN_PROD=false
                RUN_E2E=false
                shift
                ;;
            --security-only)
                RUN_API=false
                RUN_PROD=false
                RUN_E2E=false
                shift
                ;;
            --prod-only)
                RUN_API=false
                RUN_SECURITY=false
                RUN_E2E=false
                shift
                ;;
            --e2e-only)
                RUN_API=false
                RUN_SECURITY=false
                RUN_PROD=false
                shift
                ;;
            --skip-install)
                SKIP_INSTALL=true
                shift
                ;;
            --skip-servers)
                SKIP_SERVERS=true
                shift
                ;;
            --help)
                echo "Usage: $0 [options]"
                echo "Options:"
                echo "  --api-only       Run only API tests"
                echo "  --security-only  Run only security tests"
                echo "  --prod-only      Run only production readiness tests"
                echo "  --e2e-only       Run only E2E tests"
                echo "  --skip-install   Skip npm install"
                echo "  --skip-servers   Skip starting backend/frontend servers"
                echo "  --help           Show this help"
                exit 0
                ;;
            *)
                print_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done
    
    # Trap to ensure cleanup
    trap stop_servers EXIT
    
    check_dependencies
    
    if [ "$SKIP_INSTALL" = false ]; then
        install_deps
        install_browsers
    fi
    
    run_migrations
    
    if [ "$SKIP_SERVERS" = false ]; then
        start_backend
        start_frontend
    fi
    
    # Track overall result
    OVERALL_SUCCESS=true
    
    if [ "$RUN_API" = true ]; then
        if ! run_api_tests; then
            OVERALL_SUCCESS=false
        fi
    fi
    
    if [ "$RUN_SECURITY" = true ]; then
        if ! run_security_tests; then
            OVERALL_SUCCESS=false
        fi
    fi
    
    if [ "$RUN_PROD" = true ]; then
        if ! run_prod_tests; then
            OVERALL_SUCCESS=false
        fi
    fi
    
    if [ "$RUN_E2E" = true ]; then
        if ! run_e2e_tests; then
            OVERALL_SUCCESS=false
        fi
    fi
    
    generate_summary
    
    if [ "$OVERALL_SUCCESS" = true ]; then
        print_header "All Tests Passed! 🎉"
        exit 0
    else
        print_header "Some Tests Failed ❌"
        exit 1
    fi
}

main "$@"